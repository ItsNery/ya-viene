import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Icono } from './Icono';
import { mismo, nombre, type Tramo } from './red';
import { alimentadorasAqui, cuantos, dice, dura, dondeReportar, icono, tiposDe, type Lugar, type Reporte, type Tipo } from './tiposReporte';
import * as servidor from './servidor';
import { AMARILLO, Boton, Chip, Hoja, Loseta, Paso, Pill, Text, texto, TINTA, useTema } from './ui';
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
    <View style={{ gap: 4, marginTop: 4 }}>
      <View style={{ backgroundColor: AMARILLO, marginHorizontal: -16, paddingHorizontal: 16 }}>
        {lista.slice(0, tope).map((r) => <Paso key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`} color={TINTA} icono={icono(r.tipo)} t={dice(r.tipo)} sub={`${donde(r)}. ${cuantos(r)}.`} />)}</View>
      {lista.length > tope && <Text style={s.suave}>{lista.length === 3 ? 'Hay otro reporte' : `Hay otros ${lista.length - 2} reportes`} en la pestaña Líneas.</Text>}
    </View>
  );
}

/** Botón flotante, en las dos pestañas: reportar en la parada donde estás y teléfonos. Arriba del camión, solo teléfonos. */
export function Flotante({ tramo, viajando, reportes, refrescar }: { tramo: Tramo | null; viajando: boolean; reportes: Reporte[]; refrescar: () => Promise<void> }) {
  const { c } = useTema(), [abierto, setAbierto] = useState(false), [nota, setNota] = useState(false);
  // Las primeras veces el megáfono lleva su palabra; ya que lo conoces, se queda solo.
  const [conTexto, setConTexto] = useState(false), ya = (n: number) => { AsyncStorage.setItem('megafono', String(n)).catch(() => {}); };
  useEffect(() => { AsyncStorage.getItem('megafono').then((x) => { const n = Number(x ?? 0); setConTexto(n < 5); if (n < 5) ya(n + 1); }).catch(() => {}); }, []);
  useEffect(() => { if (!nota) return; const r = setTimeout(() => setNota(false), 5000); return () => clearTimeout(r); }, [nota]);
  const cerrar = () => setAbierto(false), pastilla = { backgroundColor: c.tinta, borderRadius: 28, elevation: 4, paddingHorizontal: 18 };
  return (
    <>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 16, bottom: 14, alignItems: 'flex-end', gap: 8 }}>
        {nota && <View style={[pastilla, { borderRadius: 8, paddingVertical: 12 }]}><Text accessibilityLiveRegion="polite" style={{ color: c.fondo, fontSize: 14, fontWeight: '600' }}>Gracias, ya lo ven los demás.</Text></View>}
        <Pressable accessibilityRole="button" accessibilityLabel={viajando ? 'Teléfonos de ayuda' : 'Reportar o ayuda'} onPress={() => { setNota(false); setAbierto(true); if (!viajando) { ya(5); setConTexto(false); } }}
          style={({ pressed }) => [pastilla, { minHeight: 56, minWidth: 56, paddingHorizontal: 15, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 }]}>
          <Icono n={viajando ? 'telefono' : 'reportar'} lado={25} color={c.fondo} />{conTexto && !viajando && <Text style={{ color: c.fondo, fontSize: 16, fontWeight: '800' }}>Reportar</Text>}</Pressable>
      </View>
      {abierto && (viajando ? <Hoja titulo="Ayuda" cerrar={cerrar}><Ayuda /></Hoja>
        : <Reportar tramo={tramo} reportes={reportes} cerrar={cerrar} listo={() => { cerrar(); setNota(true); refrescar(); }} />)}
    </>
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
  // Lo que dura horas y ya reportaron ahí se confirma o se da por terminado.
  const confirma = (tipo: Tipo) => (dura(tipo) ? reportes.find((r) => r.tipo === tipo && r.linea === cual?.linea && r.sentido === cual.sentido && r.estacion === cual.estacion) : undefined);
  const lejos = cerca && !cerca.lugares.length && !cerca.rutas.length, estas = cerca && (cerca.lugares.length ? cerca.cerca : cerca.rutas[0]?.estacion);
  return (
    <Hoja titulo={cual ? `¿Qué pasa en ${cual.estacion}?` : estas ? `Estás en ${estas}` : 'Reportar'} cerrar={cerrar}>
      {!!error && <Text style={s.aviso} accessibilityLiveRegion="polite">{error}</Text>}
      {busca && <Text style={s.txt} accessibilityLiveRegion="polite">Viendo en qué parada estás…</Text>}
      {lejos && <Text style={s.txt} accessibilityLiveRegion="polite">Para reportar tienes que estar en la parada. La más cercana es {cerca.cerca}, a {cerca.metros < 950 ? `${Math.max(1, Math.round(cerca.metros / 100)) * 100} m` : `${Math.round(cerca.metros / 1000)} km`}.</Text>}
      {!busca && !cual && (!!lejos || !!error) && <Boton centro icono="aqui" t="Buscar otra vez" onPress={buscar} />}
      {!lejos && cerca && <View style={{ gap: 8 }}>
        {!cual && <Text style={s.txt}>{ali ? '¿Cuál esperas?' : '¿Hacia dónde vas?'}</Text>}
        <View style={s.fila}>
          {(ali ? cerca.rutas : cerca.lugares).map((l) => <Pill key={`${l.linea}|${l.sentido}`} linea={l.linea} si={cual === l} t={`Hacia ${l.hacia}`} a11y={`${nombre(l.linea)} hacia ${l.hacia}`} onPress={() => setCual(l)}>{ali && <Chip linea={l.linea} lado={22} aro />}</Pill>)}
          {cerca.rutas.length > 0 && cerca.lugares.length > 0 && <Pill linea={1} icono={ali ? 'volver' : 'camion'} t={ali ? 'Regresar' : 'Espero una alimentadora'} onPress={() => { setCual(null); setAli(!ali); }} />}
        </View></View>}
      {cual && <>
        {tiposDe(cual.linea).map((t) => { const ya = confirma(t.tipo); return ya && (
          <View key={t.tipo} style={{ gap: 6 }}>
            <Paso icono={t.icono} t={dice(t.tipo)} sub={`${cuantos(ya)}. ¿Sigue igual?`} />
            <View style={{ flexDirection: 'row', gap: 8 }}><Boton centro style={{ flex: 1 }} t="Sigue igual" off={ocupado} onPress={() => hacer(t.tipo, true)} /><Boton centro style={{ flex: 1 }} t="Ya no" off={ocupado} onPress={() => hacer(t.tipo, false)} /></View>
          </View>); })}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{tiposDe(cual.linea).filter((t) => !confirma(t.tipo)).map((t) => <Loseta key={t.tipo} t={t.boton} icono={t.icono} off={ocupado} onPress={() => hacer(t.tipo, true)} />)}</View>
        <Text style={s.suave}>Es anónimo y se borra solo. Tu ubicación no se manda.</Text></>}
      <Ayuda />
    </Hoja>
  );
}

/** Teléfonos oficiales, de ruta.puebla.gob.mx (diciembre de 2026). */
function Ayuda() {
  const { s } = useTema(), llamar = (n: string) => { Linking.openURL(`tel:${n}`).catch(() => {}); };
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.h2}>Teléfonos</Text>
      <View style={s.fila}><Pill linea={1} icono="telefono" t="911" a11y="Llamar a emergencias, 911" onPress={() => llamar('911')} /><Pill linea={1} icono="telefono" t="RUTA 800 800 7882" a11y="Llamar a RUTA, quejas y dudas, 800 800 7882" onPress={() => llamar('8008007882')} /></View>
      <Text style={s.suave}>El de RUTA es gratis, de 6:00 a 20:00, para quejas y dudas. Esta app no es de RUTA.</Text>
    </View>
  );
}
