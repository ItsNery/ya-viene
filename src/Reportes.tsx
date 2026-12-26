import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { distancia, tolerancia } from './linea';
import type { Tramo } from './red';
import { cuantos, dice, dura, lugarDe, TIPOS, type Reporte, type Tipo } from './tiposReporte';
import * as servidor from './servidor';
import { Boton, Text, texto, useTema } from './ui';
import { ubicar } from './viaje';

type Lugar = Pick<Reporte, 'linea' | 'sentido' | 'estacion'>;
const CERCA = 250; // metros a la parada para poder reportar

/** Manda un reporte. El id es al azar y solo sirve para no contarte dos veces en el mismo reporte. */
async function mandar(l: Lugar, tipo: Tipo, sigue: boolean) {
  const k = `${l.linea}|${l.sentido}|${l.estacion}|${tipo}`, g: Record<string, { id: string; hora: number }> = JSON.parse((await AsyncStorage.getItem('reportes')) ?? '{}');
  for (const x of Object.keys(g)) if (Date.now() - g[x].hora > 3 * 3600000) delete g[x];
  g[k] = { id: g[k]?.id ?? Crypto.randomUUID(), hora: Date.now() };
  await servidor.reportarParada(g[k].id, l.linea, l.sentido, l.estacion, tipo, sigue);
  await AsyncStorage.setItem('reportes', JSON.stringify(g));
}

/** Lo que otros reportan de tu viaje, y el botón para reportar desde tu parada. */
export function Reportes({ lista, tramo, refrescar }: { lista: Reporte[]; tramo: Tramo; refrescar: () => Promise<void> }) {
  const { s } = useTema(), [abierto, setAbierto] = useState(false), [ocupado, setOcupado] = useState(false), [nota, setNota] = useState('');
  const aqui = lugarDe(tramo), lugar = `${aqui.linea}|${aqui.sentido}|${aqui.estacion}`;
  useEffect(() => { setAbierto(false); setNota(''); }, [lugar]);
  const hacer = async (l: Lugar, tipo: Tipo, sigue: boolean, enParada: boolean) => {
    setOcupado(true); setNota('');
    try {
      if (enParada) { // se revisa en el teléfono: la ubicación no se manda
        const u = await ubicar();
        if (distancia(u.punto, [tramo.sube.lat, tramo.sube.lon]) > CERCA + tolerancia(u.precision)) throw new Error(`Solo se reporta estando en ${tramo.sube.nombre}.`);
      }
      await mandar(l, tipo, sigue);
      setAbierto(false); setNota('Gracias, ya lo ven los demás.');
      await refrescar();
    } catch (x) { setNota(texto(x)); }
    setOcupado(false);
  };
  return (
    <View style={{ gap: 10 }}>
      {lista.map((r) => (
        <View key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`} style={[s.boton, { gap: 8, paddingVertical: 12 }]}>
          <View><Text style={[s.txt, { fontWeight: '800' }]}>{dice(r.tipo)}</Text><Text style={s.suave}>{r.tipo === 'trafico' ? 'Cerca de' : 'En'} {r.estacion}. {cuantos(r)}.</Text></View>
          {dura(r.tipo) && <View style={{ flexDirection: 'row', gap: 8 }}>
            <Boton centro style={{ flex: 1 }} t="Sigue igual" off={ocupado} onPress={() => hacer(r, r.tipo, true, false)} /><Boton centro style={{ flex: 1 }} t="Ya no" off={ocupado} onPress={() => hacer(r, r.tipo, false, false)} /></View>}
        </View>))}
      {!!nota && <Text style={s.suave} accessibilityLiveRegion="polite">{nota}</Text>}
      {abierto ? <><View><Text style={s.h2}>¿Qué pasa en {tramo.sube.nombre}?</Text><Text style={s.suave}>Es anónimo y se borra solo. Tu ubicación no se manda.</Text></View>
        {TIPOS.map((t) => <Boton key={t.tipo} t={t.boton} off={ocupado} onPress={() => hacer(aqui, t.tipo, true, true)} />)}
        <Pressable accessibilityRole="button" onPress={() => setAbierto(false)} style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}><Text style={s.botonT}>Cancelar</Text></Pressable></>
        : <Boton centro t="Reportar algo en tu parada" onPress={() => { setNota(''); setAbierto(true); }} />}
    </View>
  );
}

/** Teléfonos oficiales, de ruta.puebla.gob.mx (diciembre de 2026). */
export function Ayuda() {
  const { s } = useTema(), llamar = (n: string) => { Linking.openURL(`tel:${n}`).catch(() => {}); };
  return (
    <View style={[s.corte, { marginTop: 22 }]}>
      <Text style={s.h2}>Teléfonos</Text>
      <Boton t="Emergencias: 911" onPress={() => llamar('911')} />
      <Boton t="RUTA, quejas y dudas: 800 800 7882" onPress={() => llamar('8008007882')} />
      <Text style={s.suave}>El de RUTA es gratis y contesta de 6:00 a 20:00. Esta app no es de RUTA.</Text>
    </View>
  );
}
