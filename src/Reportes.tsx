import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mismo, nombre, type Tramo } from './red';
import { alimentadorasAqui, cuantos, dice, dura, dondeReportar, tiposDe, type Lugar, type Reporte, type Tipo } from './tiposReporte';
import * as servidor from './servidor';
import { Boton, COLOR, Text, texto, useTema } from './ui';
import { ubicar } from './viaje';

/** Manda un reporte. El id es al azar y solo sirve para no contarte dos veces en el mismo reporte. */
async function mandar(l: Lugar, tipo: Tipo, sigue: boolean) {
  const k = `${l.linea}|${l.sentido}|${l.clave ?? l.estacion}|${tipo}`, g: Record<string, { id: string; hora: number }> = JSON.parse((await AsyncStorage.getItem('reportes')) ?? '{}');
  for (const x of Object.keys(g)) if (Date.now() - g[x].hora > 3 * 3600000) delete g[x];
  g[k] = { id: g[k]?.id ?? Crypto.randomUUID(), hora: Date.now() };
  await servidor.reportarParada(g[k].id, l.linea, l.sentido, l.clave ?? l.estacion, tipo, sigue);
  await AsyncStorage.setItem('reportes', JSON.stringify(g));
}

const donde = (r: Reporte) => `${r.tipo === 'trafico' ? 'Cerca de' : 'En'} ${r.estacion}`;

/** Lo que otros reportan de tu viaje, en corto. En la pestaña Líneas están todos, menos los de alimentadoras: para esos va `todos`. */
export function Reportes({ lista, todos }: { lista: Reporte[]; todos?: boolean }) {
  const { s } = useTema(), tope = todos ? lista.length : 2;
  if (!lista.length) return null;
  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      {lista.slice(0, tope).map((r) => (
        <View key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`}>
          <Text style={[s.txt, { fontWeight: '800' }]}>{dice(r.tipo)}</Text><Text style={s.suave}>{donde(r)}. {cuantos(r)}.</Text></View>))}
      {lista.length > tope && <Text style={s.suave}>{lista.length === 3 ? 'Hay otro reporte' : `Hay otros ${lista.length - 2} reportes`} en la pestaña Líneas.</Text>}
    </View>
  );
}

/** Botón flotante, en las dos pestañas: reportar en la parada donde estás y teléfonos. Arriba del camión, solo teléfonos. */
export function Flotante({ tramo, viajando, reportes, refrescar }: { tramo: Tramo | null; viajando: boolean; reportes: Reporte[]; refrescar: () => Promise<void> }) {
  const { c } = useTema(), [abierto, setAbierto] = useState(false), [nota, setNota] = useState(false);
  useEffect(() => { if (!nota) return; const r = setTimeout(() => setNota(false), 5000); return () => clearTimeout(r); }, [nota]);
  const cerrar = () => setAbierto(false), pastilla = { backgroundColor: c.tinta, borderRadius: 28, elevation: 4, paddingHorizontal: 18 };
  return (
    <>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 16, bottom: 14, alignItems: 'flex-end', gap: 8 }}>
        {nota && <View style={[pastilla, { borderRadius: 8, paddingVertical: 12 }]}><Text accessibilityLiveRegion="polite" style={{ color: c.fondo, fontSize: 14, fontWeight: '600' }}>Gracias, ya lo ven los demás.</Text></View>}
        <Pressable accessibilityRole="button" onPress={() => { setNota(false); setAbierto(true); }} style={({ pressed }) => [pastilla, { minHeight: 52, justifyContent: 'center', opacity: pressed ? 0.8 : 1 }]}>
          <Text style={{ color: c.fondo, fontSize: 16, fontWeight: '800' }}>{viajando ? 'Ayuda' : 'Reportar o ayuda'}</Text></Pressable>
      </View>
      {abierto && (viajando ? <Hoja titulo="Ayuda" linea={1} cerrar={cerrar}><Ayuda /></Hoja>
        : <Reportar tramo={tramo} reportes={reportes} cerrar={cerrar} listo={() => { cerrar(); setNota(true); refrescar(); }} />)}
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

function Reportar({ tramo, reportes, cerrar, listo }: { tramo: Tramo | null; reportes: Reporte[]; cerrar: () => void; listo: () => void }) {
  const { s } = useTema(), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const [busca, setBusca] = useState(true), [cual, setCual] = useState<Lugar | null>(null), [cerca, setCerca] = useState<(ReturnType<typeof dondeReportar> & { rutas: ReturnType<typeof alimentadorasAqui> }) | null>(null), [ali, setAli] = useState(false), hora = useRef(0);
  // Se revisa en el teléfono: la ubicación no se manda.
  const buscar = async () => {
    setBusca(true); setError(''); setCual(null); setCerca(null); setAli(false);
    try {
      const u = await ubicar();
      if (Date.now() - u.hora > 60000) throw new Error('El GPS todavía no te ubica bien. Intenta otra vez en unos segundos.');
      const r = dondeReportar(u.punto, u.precision, tramo), rutas = alimentadorasAqui(u.punto, u.precision, tramo), tuya = !!tramo && rutas.length === 1 && rutas[0].linea === tramo.linea;
      hora.current = Date.now(); setCerca({ ...r, rutas }); setAli(!r.lugares.length);
      // Si solo puede ser una, no se pregunta. En una terminal con alimentadoras sí, salvo que tu viaje ya lo diga.
      if (tuya) setCual(rutas[0]); else if (r.lugares.length === 1 && (!rutas.length || (tramo && mismo(r.lugares[0].linea, tramo.linea) && r.lugares[0].estacion === tramo.sube.nombre))) setCual(r.lugares[0]); else if (!r.lugares.length && rutas.length === 1) setCual(rutas[0]);
    } catch (x) { setError(texto(x)); }
    setBusca(false);
  };
  useEffect(() => { buscar(); }, []);
  const hacer = async (tipo: Tipo, sigue: boolean) => {
    if (!cual) return;
    if (Date.now() - hora.current > 120000) return buscar(); // dejaste abierta la pantalla: quizá ya no estás ahí
    setOcupado(true); setError('');
    try { await mandar(cual, tipo, sigue); listo(); } catch (x) { setError(texto(x)); setOcupado(false); }
  };
  const lejos = cerca && !cerca.lugares.length && !cerca.rutas.length, estas = cerca && (cerca.lugares.length ? cerca.cerca : cerca.rutas[0]?.estacion);
  return (
    <Hoja titulo={cual ? `¿Qué pasa en ${cual.estacion}?` : estas ? `Estás en ${estas}` : 'Reportar'} linea={cual?.linea ?? cerca?.lugares[0]?.linea ?? cerca?.rutas[0]?.linea ?? 1} cerrar={cerrar}>
      {!!error && <Text style={s.aviso} accessibilityLiveRegion="polite">{error}</Text>}
      {busca && <Text style={s.txt} accessibilityLiveRegion="polite">Viendo en qué parada estás…</Text>}
      {lejos && <Text style={s.txt} accessibilityLiveRegion="polite">Para reportar tienes que estar en la parada. La más cercana es {cerca.cerca}, a {cerca.metros < 950 ? `${Math.max(1, Math.round(cerca.metros / 100)) * 100} m` : `${Math.round(cerca.metros / 1000)} km`}.</Text>}
      {!busca && !cual && (!!lejos || !!error) && <Boton centro t="Buscar otra vez" onPress={buscar} />}
      {!cual && !lejos && cerca && !ali && <><Text style={s.h2}>¿Hacia dónde vas?</Text>{cerca.lugares.map((l) => <Boton key={`${l.linea}|${l.sentido}`} t={`Hacia ${l.hacia}`} onPress={() => setCual(l)} />)}
        {cerca.rutas.length > 0 && <Boton t="Espero una alimentadora" onPress={() => setAli(true)} />}</>}
      {!cual && !lejos && cerca && ali && <><Text style={s.h2}>¿Cuál esperas?</Text>{cerca.rutas.map((l) => <Boton key={`${l.linea}|${l.sentido}`} t={l.titulo} onPress={() => setCual(l)} />)}
        {cerca.lugares.length > 0 && <Boton centro t="Regresar" onPress={() => setAli(false)} />}</>}
      {cual && <><Text style={s.suave}>{cual.clave ? `${nombre(cual.linea)} hacia` : 'Hacia'} {cual.hacia}. Es anónimo y se borra solo. Tu ubicación no se manda.</Text>
        {tiposDe(cual.linea).map((t) => { const ya = dura(t.tipo) && reportes.find((r) => r.tipo === t.tipo && r.linea === cual.linea && r.sentido === cual.sentido && r.estacion === cual.estacion); return ya ? (
          <View key={t.tipo} style={{ gap: 8, paddingVertical: 6 }}>
            <View><Text style={[s.txt, { fontWeight: '800' }]}>{dice(t.tipo)}</Text><Text style={s.suave}>{cuantos(ya)}. ¿Sigue igual?</Text></View>
            <View style={{ flexDirection: 'row', gap: 8 }}><Boton centro style={{ flex: 1 }} t="Sigue igual" off={ocupado} onPress={() => hacer(t.tipo, true)} /><Boton centro style={{ flex: 1 }} t="Ya no" off={ocupado} onPress={() => hacer(t.tipo, false)} /></View>
          </View>) : <Boton key={t.tipo} t={t.boton} off={ocupado} onPress={() => hacer(t.tipo, true)} />; })}
        {!cual.clave && !!cerca?.rutas.length && <Boton centro t="Espero una alimentadora" onPress={() => { setCual(null); setAli(true); }} />}</>}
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
