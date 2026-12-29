import AsyncStorage from '@react-native-async-storage/async-storage';
import { alimentadora, esAlimentadora } from './alimentadoras';
import type { Camion } from './linea';
import type { Reporte, Tipo } from './tiposReporte';

type Conexion = { url: string; clave: string };
const fija = { url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', clave: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '' };

export async function conexion(): Promise<Conexion | null> {
  if (fija.url && fija.clave) return fija;
  const s = await AsyncStorage.getItem('conexion');
  return s ? JSON.parse(s) : null;
}
export const guardarConexion = (c: Conexion) => AsyncStorage.setItem('conexion', JSON.stringify(c));

async function rpc(nombre: string, datos: object = {}, con?: Conexion) {
  const c = con ?? (await conexion());
  if (!c) throw new Error('Falta conectar el servidor');
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), 10000);
  try {
    const r = await fetch(`${c.url}/rest/v1/rpc/${nombre}`, {
      method: 'POST',
      headers: { apikey: c.clave, 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
      signal: corte.signal,
    });
    if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  } finally {
    clearTimeout(reloj);
  }
}
/** Con las alimentadoras. */
export const camiones = (con?: Conexion): Promise<Camion[]> => rpc('camiones', { p_todas: true }, con);
export const compartir = (viaje: string, linea: number, sentido: number, metros: number) => rpc('compartir', { p_viaje: viaje, p_linea: linea, p_sentido: sentido, p_metros: metros });
export const reportar = (viaje: string, tipo: string, valor: number) => rpc('reportar', { p_viaje: viaje, p_tipo: tipo, p_valor: valor });
/** Lo que se reporta desde las paradas y sigue vigente. */
export const reportesParada = async (): Promise<Reporte[]> => ((await rpc('reportes_parada')) ?? []).flatMap((r: Reporte) => {
  if (!esAlimentadora(r.linea)) return [r];
  // En el servidor las paradas de alimentadora van por número: "Parada 12".
  const e = alimentadora(r.linea)?.sentidos[r.sentido]?.estaciones[Number(r.estacion.slice(7)) - 1];
  return e ? [{ ...r, estacion: e.nombre }] : [];
});
export const reportarParada = (id: string, linea: number, sentido: number, estacion: string, tipo: Tipo, sigue: boolean) => rpc('reportar_parada', { p_id: id, p_linea: linea, p_sentido: sentido, p_estacion: estacion, p_tipo: tipo, p_sigue: sigue });
export const bajar = (viaje: string) => rpc('bajar', { p_viaje: viaje });
/** Segundos desde que pasó por ahí el último camión compartido, o null. */
export const ultimoPaso = (linea: number, sentido: number, metros: number): Promise<number | null> => rpc('ultimo_paso', { p_linea: linea, p_sentido: sentido, p_metros: metros });
/** Cuánto se tarda un camión en cada tramo a esta hora, según los viajes compartidos. */
export const tiempos = async (): Promise<Record<string, number>> => Object.fromEntries(((await rpc('tiempos')) ?? []).map((x: { linea: number; sentido: number; tramo: number; segundos: number }) => [`${x.linea}|${x.sentido}|${x.tramo}`, x.segundos]));
/** Última versión publicada de la app, como "0.5.0". */
export const version = (): Promise<string | null> => rpc('version_app');
/** Desde cuándo corre el ciclo Alpha-16 de Septiembre, en milisegundos, o null si no hay fecha. */
export const ciclo = (): Promise<number | null> => rpc('ciclo_app');
/** Algo que no coincide en una alimentadora. `parada` cuenta desde 1; 0 es toda la ruta. */
export const corregir = (linea: number, sentido: number, parada: number, tipo: string) => rpc('corregir', { p_linea: linea, p_sentido: sentido, p_parada: parada, p_tipo: tipo });
export type Aviso = { id: number; titulo: string; texto: string };
/** Cambio en el servicio que le importa a todos, si hay uno vigente. */
export const aviso = (): Promise<Aviso | null> => rpc('aviso_app');
