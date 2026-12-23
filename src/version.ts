import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import app from '../app.json';
import { esMenor } from './comparar';
import * as servidor from './servidor';

// La dirección va fija aquí: el servidor solo dice el número, nunca de dónde bajar la app.
const DESCARGA = 'https://github.com/ItsNery/ya-viene/releases/latest';

/** Número de la versión nueva, o null si ya traes la última o dijiste que luego. */
export async function buscar(): Promise<string | null> {
  if (Platform.OS === 'ios') return null;
  const v = await servidor.version();
  if (!v || !esMenor(app.expo.version, v)) return null;
  return (await AsyncStorage.getItem('luego')) === v ? null : v;
}
export const luego = (v: string) => AsyncStorage.setItem('luego', v);
export const descargar = () => Linking.openURL(DESCARGA);
