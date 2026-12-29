// Una vez al día, con la app cerrada, pregunta si hay versión nueva o cambio en el servicio y lo dice con una notificación del propio teléfono.
// No pasa por ningún servidor de notificaciones. Tras reiniciar el teléfono vuelve a correr al abrir la app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { avisarNovedad, pedirNovedades, puedeAvisar } from './avisos';
import * as servidor from './servidor';
import * as version from './version';

const TAREA = 'novedades', APAGADO = 'sinNovedades', DIA = 1440; // minutos
/** Lo último que ya se vio o se avisó, para no repetirlo. */
export const visto = (que: 'version' | 'aviso', v: string) => AsyncStorage.setItem(`visto-${que}`, v);
const yaVisto = async (que: 'version' | 'aviso', v: string) => (await AsyncStorage.getItem(`visto-${que}`)) === v;

export async function revisar() {
  if ((await AsyncStorage.getItem(APAGADO)) || !(await puedeAvisar())) return;
  const [v, a] = await Promise.all([version.buscar(), servidor.aviso()]);
  // Se apunta antes de avisar: mejor perder uno que repetirlo a diario.
  if (v && !(await yaVisto('version', v))) { await visto('version', v); await avisarNovedad('version', `Ya salió la versión ${v}`, 'Ábrela para descargarla. Se instala encima, no pierdes nada.'); }
  if (a && !(await yaVisto('aviso', String(a.id)))) { await visto('aviso', String(a.id)); await avisarNovedad('servicio', a.titulo, a.texto); }
}
if (Platform.OS !== 'web') TaskManager.defineTask(TAREA, async () => {
  try { await revisar(); return BackgroundTask.BackgroundTaskResult.Success; } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

const registrar = async (si: boolean) => {
  if (Platform.OS === 'web') return;
  const ya = await TaskManager.isTaskRegisteredAsync(TAREA);
  if (si && !ya) await BackgroundTask.registerTaskAsync(TAREA, { minimumInterval: DIA });
  if (!si && ya) await BackgroundTask.unregisterTaskAsync(TAREA);
};
/** Si va a avisar. Se llama al abrir la app. */
export async function encendidas(): Promise<boolean> {
  const si = !(await AsyncStorage.getItem(APAGADO)) && (await puedeAvisar());
  await registrar(si).catch(() => {});
  return si;
}
/** Falso si el teléfono no dio permiso. */
export async function cambiar(si: boolean): Promise<boolean> {
  if (si) await AsyncStorage.removeItem(APAGADO); else await AsyncStorage.setItem(APAGADO, '1');
  const puede = !si || (await pedirNovedades());
  await registrar(si && puede).catch(() => {});
  return puede;
}
/** El aviso vigente que todavía no cierras. */
export async function pendiente(): Promise<servidor.Aviso | null> {
  const a = await servidor.aviso();
  if (!a || (await AsyncStorage.getItem('aviso-cerrado')) === String(a.id)) return null;
  await visto('aviso', String(a.id));
  return a;
}
export const cerrar = (a: servidor.Aviso) => AsyncStorage.setItem('aviso-cerrado', String(a.id));
