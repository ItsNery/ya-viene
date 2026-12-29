import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { nombreRuta, type Ruta } from './alimentadoras';
import type { Sentido } from './linea';
import * as servidor from './servidor';
import { Boton, Pill, Text, texto, Toca, useTema } from './ui';

/** Para que quien sí usa la ruta nos diga qué está mal. Un toque, sin escribir nada y una vez por teléfono. */
export function Corrige({ r, s: o, sube }: { r: Ruta; s: Sentido; sube: number }) {
  const { s } = useTema(), [abierto, setAbierto] = useState(false), [ya, setYa] = useState<string[]>([]), [va, setVa] = useState(false), [error, setError] = useState('');
  useEffect(() => { AsyncStorage.getItem('correcciones').then((x) => { if (x) setYa(JSON.parse(x)); }).catch(() => {}); }, []);
  const e = o.estaciones[sube].nombre;
  const op = [['domingo', 0, 'Los domingos va por otro lado'], ['recorrido', 0, 'El recorrido ya cambió'], ['parada', sube + 1, `En ${e} no hay parada`], ['nombre', sube + 1, `${e} se llama de otra forma`]] as const;
  const manda = async (tipo: string, n: number, k: string) => {
    setVa(true); setError('');
    try { await servidor.corregir(r.id, o.sentido, n, tipo); const l = [...ya, k]; setYa(l); await AsyncStorage.setItem('correcciones', JSON.stringify(l)); } catch (x) { setError(texto(x)); }
    setVa(false);
  };
  if (!abierto) return <View style={s.fila}><Pill linea={r.id} icono="bandera" t="¿Algo no coincide?" onPress={() => setAbierto(true)} /></View>;
  return (
    <View style={[s.corte, { marginTop: 10 }]}>
      <View style={{ flexDirection: 'row' }}><View style={{ flex: 1 }}><Text style={s.h2}>¿Qué no coincide en la {nombreRuta(r)}?</Text><Text style={s.suave}>Es anónimo. Con lo que más gente marque la corregimos.</Text></View><Toca icono="cerrar" t="Cerrar" onPress={() => setAbierto(false)} /></View>
      {!!error && <Text style={s.aviso} accessibilityLiveRegion="polite">{error}</Text>}
      {op.map(([tipo, n, t]) => { const k = `${r.id}|${o.sentido}|${n}|${tipo}`, listo = ya.includes(k); return listo ? <Text key={k} style={s.txt} accessibilityLiveRegion="polite">{t}. Gracias, ya lo apuntamos.</Text> : <Boton key={k} t={t} off={va} onPress={() => manda(tipo, n, k)} />; })}
    </View>
  );
}
