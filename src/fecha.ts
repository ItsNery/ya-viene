// Desde cuándo corre el ciclo Alpha-16 de Septiembre: lo dice el servidor y se guarda en el teléfono.
// Se lee al arrancar y antes que nada, porque con eso se arma la red. Por eso es un archivo: AsyncStorage no se puede leer sin esperar.
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const NOMBRE = 'ciclo-desde', web = Platform.OS === 'web', archivo = () => new File(Paths.document, NOMBRE);
const leer = () => { const n = Number(web ? localStorage.getItem(NOMBRE) : archivo().exists ? archivo().textSync() : ''); return n > 0 ? n : undefined; };
const poner = () => { (globalThis as { cicloDesde?: number }).cicloDesde = leer(); };
try { poner(); } catch {}

/** `ms` es null si no hay fecha. Vale lo que quedó escrito: si no se pudo guardar, todo sigue como estaba. */
export function guardarCiclo(ms: number | null) {
  const x = ms ? String(ms) : '';
  if (web) localStorage.setItem(NOMBRE, x); else archivo().writeSync(x);
  poner();
}
