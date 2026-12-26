import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distancia, tolerancia } from './linea';
import type { Tramo } from './red';
import { cuantos, dice, dura, lugarDe, TIPOS, type Reporte, type Tipo } from './tiposReporte';
import * as servidor from './servidor';
import { Boton, COLOR, Text, texto, useTema } from './ui';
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

const donde = (r: Reporte) => `${r.tipo === 'trafico' ? 'Cerca de' : 'En'} ${r.estacion}`;

/** Lo que otros reportan de tu viaje, en corto. En la pestaña Líneas están todos. */
export function Reportes({ lista }: { lista: Reporte[] }) {
  const { s } = useTema();
  if (!lista.length) return null;
  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      {lista.slice(0, 2).map((r) => (
        <View key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`}>
          <Text style={[s.txt, { fontWeight: '800' }]}>{dice(r.tipo)}</Text><Text style={s.suave}>{donde(r)}. {cuantos(r)}.</Text></View>))}
      {lista.length > 2 && <Text style={s.suave}>{lista.length === 3 ? 'Hay otro reporte' : `Hay otros ${lista.length - 2} reportes`} en la pestaña Líneas.</Text>}
    </View>
  );
}

/** Botón flotante, en las dos pestañas: reportar en la parada de tu viaje y teléfonos. Arriba del camión, sin `tramo`, solo teléfonos. */
export function Flotante({ tramo, reportes, refrescar }: { tramo: Tramo | null; reportes: Reporte[]; refrescar: () => Promise<void> }) {
  const { c } = useTema(), [abierto, setAbierto] = useState(false), [nota, setNota] = useState(false), aqui = tramo && lugarDe(tramo);
  useEffect(() => { if (!nota) return; const r = setTimeout(() => setNota(false), 5000); return () => clearTimeout(r); }, [nota]);
  const cerrar = () => setAbierto(false), pastilla = { backgroundColor: c.tinta, borderRadius: 28, elevation: 4, paddingHorizontal: 18 };
  return (
    <>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 16, bottom: 14, alignItems: 'flex-end', gap: 8 }}>
        {nota && <View style={[pastilla, { borderRadius: 8, paddingVertical: 12 }]}><Text accessibilityLiveRegion="polite" style={{ color: c.fondo, fontSize: 14, fontWeight: '600' }}>Gracias, ya lo ven los demás.</Text></View>}
        <Pressable accessibilityRole="button" onPress={() => { setNota(false); setAbierto(true); }} style={({ pressed }) => [pastilla, { minHeight: 52, justifyContent: 'center', opacity: pressed ? 0.8 : 1 }]}>
          <Text style={{ color: c.fondo, fontSize: 16, fontWeight: '800' }}>{tramo ? 'Reportar o ayuda' : 'Ayuda'}</Text></Pressable>
      </View>
      {abierto && (tramo && aqui ? <Reportar aqui={aqui} tramo={tramo} cerrar={cerrar} listo={() => { cerrar(); setNota(true); refrescar(); }}
        lista={reportes.filter((r) => dura(r.tipo) && r.linea === aqui.linea && r.sentido === aqui.sentido && r.estacion === aqui.estacion)} />
        : <Hoja titulo="Ayuda" linea={1} cerrar={cerrar}><Ayuda /></Hoja>)}
    </>
  );
}

function Hoja({ titulo, linea, cerrar, children }: { titulo: string; linea: number; cerrar: () => void; children: ReactNode }) {
  const { s, c } = useTema(), m = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" onRequestClose={cerrar}>
      <View style={{ flex: 1, backgroundColor: c.fondo }}>
        <View style={[s.cabeza, { backgroundColor: COLOR[linea], paddingTop: m.top + 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }]}>
          <Text style={[s.marca, { flex: 1 }]}>{titulo}</Text>
          <Pressable accessibilityRole="button" onPress={cerrar} style={s.contorno}><Text style={s.contornoT}>Cerrar</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: m.bottom + 16, gap: 10 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

function Reportar({ aqui, tramo, lista, cerrar, listo }: { aqui: Lugar; tramo: Tramo; lista: Reporte[]; cerrar: () => void; listo: () => void }) {
  const { s } = useTema(), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const hacer = async (tipo: Tipo, sigue: boolean) => {
    setOcupado(true); setError('');
    try { // se revisa en el teléfono: la ubicación no se manda
      const u = await ubicar();
      if (Date.now() - u.hora > 60000) throw new Error('El GPS todavía no te ubica bien. Intenta otra vez en unos segundos.');
      if (distancia(u.punto, [tramo.sube.lat, tramo.sube.lon]) > CERCA + tolerancia(u.precision)) throw new Error(`Solo se reporta estando en ${aqui.estacion}.`);
      await mandar(aqui, tipo, sigue);
      listo();
    } catch (x) { setError(texto(x)); setOcupado(false); }
  };
  return (
    <Hoja titulo={`¿Qué pasa en ${aqui.estacion}?`} linea={aqui.linea} cerrar={cerrar}>
          <Text style={s.suave}>Es anónimo y se borra solo. Tu ubicación no se manda.</Text>
          {!!error && <Text style={s.aviso} accessibilityLiveRegion="polite">{error}</Text>}
          {ocupado && <Text style={s.suave} accessibilityLiveRegion="polite">Revisando que estés en la parada…</Text>}
          {TIPOS.map((t) => { const ya = lista.find((r) => r.tipo === t.tipo); return ya ? (
            <View key={t.tipo} style={{ gap: 8, paddingVertical: 6 }}>
              <View><Text style={[s.txt, { fontWeight: '800' }]}>{dice(t.tipo)}</Text><Text style={s.suave}>{cuantos(ya)}. ¿Sigue igual?</Text></View>
              <View style={{ flexDirection: 'row', gap: 8 }}><Boton centro style={{ flex: 1 }} t="Sigue igual" off={ocupado} onPress={() => hacer(t.tipo, true)} /><Boton centro style={{ flex: 1 }} t="Ya no" off={ocupado} onPress={() => hacer(t.tipo, false)} /></View>
            </View>) : <Boton key={t.tipo} t={t.boton} off={ocupado} onPress={() => hacer(t.tipo, true)} />; })}
          <View style={[s.corte, { marginTop: 22 }]}><Ayuda /></View>
    </Hoja>
  );
}

/** Teléfonos oficiales, de ruta.puebla.gob.mx (diciembre de 2026). */
function Ayuda() {
  const { s } = useTema(), llamar = (n: string) => { Linking.openURL(`tel:${n}`).catch(() => {}); };
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.h2}>Teléfonos</Text>
      <Boton t="Emergencias: 911" onPress={() => llamar('911')} />
      <Boton t="RUTA, quejas y dudas: 800 800 7882" onPress={() => llamar('8008007882')} />
      <Text style={s.suave}>El de RUTA es gratis y contesta de 6:00 a 20:00. Esta app no es de RUTA.</Text>
    </View>
  );
}
