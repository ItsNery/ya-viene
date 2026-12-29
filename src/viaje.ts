import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { esAlimentadora } from './alimentadoras';
import { avisarBajada, prepararAvisos, quitarAviso } from './avisos';
import { cuandoAvisar, decidir, faltan, type Lectura, type Punto, type Viaje } from './linea';
import { sentido, type Candidata } from './red';
import * as servidor from './servidor';

const TAREA = 'compartir-camion';
export type Estado = { viaje: Viaje; metros: number; enviado: number | null; fin: null | 'llegaste' | 'saliste' | 'bajaste' };

export async function leer(): Promise<Estado | null> {
  const s = await AsyncStorage.getItem('viaje2');
  return s ? JSON.parse(s) : null;
}
const guardar = (e: Estado) => AsyncStorage.setItem('viaje2', JSON.stringify(e));
export const olvidar = () => AsyncStorage.removeItem('viaje2');

async function apagar() {
  if (await Location.hasStartedLocationUpdatesAsync(TAREA)) await Location.stopLocationUpdatesAsync(TAREA);
}

const ESPERA = 8000;
let cierra = 0; // cuándo se empezó a cerrar el último viaje
export async function terminar(e: Estado, motivo: NonNullable<Estado['fin']>) {
  cierra = Date.now();
  await guardar({ ...e, fin: motivo });
  await quitarAviso().catch(() => {});
  // Primero se avisa: con la pantalla apagada, sin la ubicación prendida Android congela la app y el aviso no sale.
  // Si no hay señal se apaga igual, y el servidor lo oculta a los 90 s.
  await Promise.race([servidor.bajar(e.viaje.id).catch(() => {}), new Promise((r) => setTimeout(r, ESPERA))]);
  const y = await leer();
  if (!y || y.fin || y.viaje.id === e.viaje.id) await apagar(); // si ya empezó otro viaje, la ubicación es de ese
}

// Corre también con la pantalla apagada. Se define al cargar la app, como pide TaskManager.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREA, async ({ data, error }) => {
  const l = data?.locations?.at(-1);
  if (error || !l) return;
  const e = await leer();
  if (!e) return apagar();
  if (e.fin) return Date.now() - cierra < ESPERA + 2000 ? undefined : apagar(); // se está avisando; si se atoró, se apaga aquí
  const d = decidir(e.viaje, { punto: [l.coords.latitude, l.coords.longitude], precision: l.coords.accuracy, hora: l.timestamp }, sentido(e.viaje.linea, e.viaje.sentido));
  if (d.tipo === 'terminar') return terminar(e, d.motivo);
  if (d.tipo === 'enviar') {
    e.metros = d.metros;
    const falta = faltan(d.metros, e.viaje.destino, sentido(e.viaje.linea, e.viaje.sentido).estaciones);
    if (e.viaje.avisarA && falta <= e.viaje.avisarA) {
      delete e.viaje.avisarA;
      await guardar(e); // antes de usar la red, para no avisar dos veces
      await avisarBajada(e.viaje.parada, falta, esAlimentadora(e.viaje.linea) ? 'parada' : undefined).catch(() => {});
    }
    try {
      await servidor.compartir(e.viaje.id, e.viaje.linea, e.viaje.sentido, d.metros);
      e.enviado = Date.now();
    } catch {} // sin señal: la siguiente lectura lo vuelve a intentar
  }
  const ahora = await leer(); // pudo bajarse mientras se enviaba
  if (ahora?.viaje.id !== e.viaje.id || ahora.fin) return void servidor.bajar(e.viaje.id).catch(() => {});
  await guardar(e);
});

/** Dónde está el teléfono, solo si ya había permiso. No molesta con preguntas ni errores. */
export async function ubicarCallado(): Promise<Punto | null> {
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
    const l = (await Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 200 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return [l.coords.latitude, l.coords.longitude];
  } catch { return null; }
}

/** Avisa cada que te mueves, solo si ya había permiso y mientras la app está al frente. Regresa cómo parar. */
export function seguir(f: (p: Punto) => void): () => void {
  let vivo = true, parar: (() => void) | undefined;
  (async () => {
    if (!(await Location.getForegroundPermissionsAsync()).granted || !vivo) return;
    const w = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 4000, distanceInterval: 5 }, (l) => { if (vivo) f([l.coords.latitude, l.coords.longitude]); });
    if (vivo) parar = () => w.remove(); else w.remove();
  })().catch(() => {}); // con el GPS apagado no hay punto, y el mapa se ve igual
  return () => { vivo = false; parar?.(); };
}

/** Dónde está el teléfono, pidiendo permiso si hace falta. */
export async function ubicar(): Promise<Lectura> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('Sin permiso de ubicación no se puede saber dónde estás.');
  const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { punto: [l.coords.latitude, l.coords.longitude], precision: l.coords.accuracy, hora: l.timestamp };
}

const encender = () => Location.startLocationUpdatesAsync(TAREA, {
  accuracy: Location.Accuracy.High,
  timeInterval: 8000,
  distanceInterval: 0,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
  foregroundService: {
    notificationTitle: 'Compartiendo tu camión',
    notificationBody: 'Sigue aunque cierres la app. Se apaga solo al llegar.',
    notificationColor: '#1c3fc4',
    killServiceOnDestroy: false, // deslizar la app para cerrarla no corta el viaje,
  },
});

/** Al abrir la app a medio viaje: vuelve a prender la ubicación por si el sistema la apagó. Un viaje olvidado se cierra. */
export async function revivir() {
  const e = await leer();
  if (!e || e.fin) return;
  if (Date.now() - Math.max(e.enviado ?? 0, e.viaje.hora) > 30 * 60000) return terminar(e, 'saliste');
  await apagar(); // hace falta: si ya está registrada, el servicio detenido no se vuelve a prender
  // Android la rechaza si la app todavía no está del todo al frente: se insiste unos segundos.
  for (let i = 1; ; i++) {
    try { return await encender(); } catch (x) { if (i === 5) throw x; }
    await new Promise((r) => setTimeout(r, 1000));
    const y = await leer();
    if (y?.viaje.id !== e.viaje.id || y.fin) return; // se bajó mientras tanto
  }
}

export async function subir(c: Candidata): Promise<Estado> {
  const avisa = await prepararAvisos(); // si lo niega igual se comparte
  const e: Estado = {
    viaje: { id: Crypto.randomUUID(), linea: c.s.linea, sentido: c.s.sentido, destino: c.destino.metros, parada: c.destino.nombre, max: c.metros, hora: Date.now(), fueraDesde: null,
      avisa, ...(avisa && { avisarA: cuandoAvisar(faltan(c.metros, c.destino.metros, c.s.estaciones)) }) },
    metros: c.metros, enviado: null, fin: null,
  };
  await guardar(e);
  try {
    await encender();
  } catch (x) {
    await olvidar();
    throw x;
  }
  return e;
}
