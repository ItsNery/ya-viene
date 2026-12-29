// Notificación local para bajar a tiempo. No usa ningún servidor de notificaciones.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CANAL = 'bajada';
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Prepara el canal y pide permiso. Falso si no se podrá avisar. */
export async function prepararAvisos(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Avisos para bajar', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 500, 250, 500, 250, 500], enableVibrate: true,
    });
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch { return false; }
}

export const avisarBajada = (parada: string, falta: number, que = 'estación') => Notifications.scheduleNotificationAsync({
  identifier: 'bajada', // el mismo siempre: si se repite, se reemplaza
  content: { title: `Bajas en ${parada}`, body: falta <= 1 ? `Es la próxima ${que}.` : `Faltan ${falta} ${que === 'parada' ? 'paradas' : 'estaciones'}.`, sound: true, color: '#1c3fc4' },
  trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
});
export const quitarAviso = () => Notifications.dismissNotificationAsync('bajada').catch(() => {});

const NOVEDADES = 'novedades';
export const puedeAvisar = async () => Platform.OS !== 'web' && (await Notifications.getPermissionsAsync()).granted;
const canalNovedades = () => (Platform.OS === 'android' ? Notifications.setNotificationChannelAsync(NOVEDADES, { name: 'Versiones nuevas y cambios de servicio', importance: Notifications.AndroidImportance.DEFAULT }) : null);
export async function pedirNovedades(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try { await canalNovedades(); return (await Notifications.requestPermissionsAsync()).granted; } catch { return false; }
}
export async function avisarNovedad(id: string, title: string, body: string) {
  await canalNovedades();
  await Notifications.scheduleNotificationAsync({ identifier: id, content: { title, body, color: '#1c3fc4' }, trigger: Platform.OS === 'android' ? { channelId: NOVEDADES } : null });
}
