import './src/viaje'; // registra la tarea de ubicación antes que nada
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Conectar } from './src/Conectar';
import { Elegir } from './src/Elegir';
import { Lineas } from './src/Lineas';
import { llegada, masCercana, minutos, type Camion } from './src/linea';
import { caminata, detectar, parada, planear, sentido, type Candidata, type Parada } from './src/red';
import * as servidor from './src/servidor';
import { AZUL, Boton, Chip, COLOR, Etiquetas, gente, PREGUNTAS, s, texto } from './src/ui';
import { leer, olvidar, subir, terminar, ubicar, type Estado } from './src/viaje';

const FIN = { llegaste: 'Llegaste', saliste: 'Te alejaste de la ruta', bajaste: 'Te bajaste' };

function Viaje({ lista, bajado, ahora, viaje, refrescar }: { lista: Camion[]; bajado: number; ahora: number; viaje: Estado | null; refrescar: () => Promise<void> }) {
  const [de, setDe] = useState<Parada>(parada('1|18 Poniente')!), [a, setA] = useState<Parada>(parada('1|Universidad Tecnológica')!);
  const [elige, setElige] = useState<null | 'de' | 'a'>(null), [dudas, setDudas] = useState<Candidata[]>([]);
  const [resp, setResp] = useState<string[]>([]), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('ruta2').then((r) => { const [x, y] = r ? JSON.parse(r).map(parada) : []; if (x && y) { setDe(x); setA(y); } });
  }, []);
  const tramos = useMemo(() => planear(de, a), [de, a]);

  const ruta = (x: Parada, y: Parada) => { setDe(x); setA(y); setDudas([]); setError(''); AsyncStorage.setItem('ruta2', JSON.stringify([x.id, y.id])); };
  const hacer = async (f: () => Promise<unknown>) => { setOcupado(true); setError(''); try { await f(); } catch (x) { setError(texto(x)); } setOcupado(false); };
  const arrancar = async (c: Candidata) => { setDudas([]); setResp([]); await subir(c); await refrescar(); };
  const meSubi = () => hacer(async () => {
    const l = await ubicar();
    if ((l.precision ?? 0) > 100) throw new Error('El GPS todavía no te ubica bien. Acércate a una ventana e intenta otra vez.');
    let c = detectar(l.punto, l.precision, a);
    if (!c.length && tramos?.length) c = detectar(l.punto, l.precision, tramos[0].baja);
    if (!c.length) throw new Error(`Desde donde estás no pasa una línea que lleve a ${(tramos?.[0].baja ?? a).nombre}. Solo se comparte desde el camión.`);
    if (c.length === 1) await arrancar(c[0]); else setDudas(c);
  });

  const viejo = (ahora - bajado) / 1000, t = tramos?.[0];
  const vienen = viejo > 90 || !t ? [] : lista.filter((c) => c.linea === t.linea && c.sentido === t.sentido)
    .map((c) => ({ c, seg: llegada({ ...c, hace: c.hace + viejo }, t.sube.metros) }))
    .filter((x): x is { c: Camion; seg: number } => x.seg !== null).sort((x, y) => x.seg - y.seg);
  const en = viaje && !viaje.fin ? viaje : null, v = en?.viaje;
  const falta = en && v ? sentido(v.linea, v.sentido).estaciones.filter((e) => e.metros - en.metros > 60 && e.metros <= v.destino).length : 0;
  const mio = en && v && lista.filter((c) => c.linea === v.linea && c.sentido === v.sentido).sort((x, y) => Math.abs(x.metros - en.metros) - Math.abs(y.metros - en.metros))[0];
  const pregunta = PREGUNTAS.find((p) => !resp.includes(p.tipo));
  const donde = (c: Camion) => masCercana(c.metros, sentido(c.linea, c.sentido).estaciones).nombre;
  const grande = en && v ? minutos(llegada({ metros: en.metros, hace: 0, velocidad: mio?.velocidad ?? null }, v.destino) ?? 0) : !t ? 'A pie' : vienen[0] ? minutos(vienen[0].seg) : 'Sin datos';
  const detalle = v ? `para ${v.parada}. ${falta === 1 ? 'Falta 1 estación' : `Faltan ${falta} estaciones`}.`
    : !t ? 'Esas dos paradas están a unos pasos.'
    : vienen[0] ? `Va cerca de ${donde(vienen[0].c)}. ${gente(vienen[0].c.personas)} desde adentro.`
    : viejo > 90 ? 'No hay conexión con el servidor.' : 'Nadie está compartiendo desde un camión que venga hacia ti.';
  // Tras un transbordo, propone seguir desde donde te dejó el camión.
  const dejo = viaje?.fin === 'llegaste' ? parada(`${viaje.viaje.linea}|${viaje.viaje.parada}`) : undefined;
  const sigue = dejo && dejo.id !== a.id && planear(dejo, a) ? dejo : undefined;

  return (
    <ScrollView>
      <View style={[s.cabeza, { backgroundColor: COLOR[v?.linea ?? t?.linea ?? 1] }]}>
        {v ? <Text style={s.marca}>Línea {v.linea} hacia {sentido(v.linea, v.sentido).hacia}</Text> : <View style={[s.ruta, { marginTop: 0 }]}>
          {(['de', 'a'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="button" style={s.sel} onPress={() => setElige(k)}>
              <Text style={s.selL}>{k === 'de' ? 'Estoy en' : 'Voy a'}</Text>
              <Text style={s.selT} numberOfLines={2}>{(k === 'de' ? de : a).nombre}</Text>
              <Text style={s.selL}>Línea {(k === 'de' ? de : a).linea}</Text>
            </Pressable>))}
        </View>}
        <Text style={s.num} accessibilityLiveRegion="polite">{grande}</Text>
        <Text style={s.det}>{detalle}</Text>
      </View>
      <View style={s.cuerpo}>
        {!!error && <Text style={s.aviso}>{error}</Text>}
        {en && v ? <>
          {falta <= 2 && <Text style={s.aviso}>Prepárate, ya casi es tu parada.</Text>}
          <Text style={s.h2}>{en.enviado && ahora - en.enviado < 60000 ? 'Estás compartiendo este camión' : 'Buscando señal para compartir'}</Text>
          <Text style={s.suave}>Los demás ven el camión, nunca a ti. Puedes apagar la pantalla.</Text>
          {pregunta ? <><Text style={[s.h2, { marginTop: 24 }]}>{pregunta.texto}</Text>
            {pregunta.op.map((o, i) => <Boton key={o} t={o} off={ocupado || !en.enviado} onPress={() => hacer(async () => { await servidor.reportar(v.id, pregunta.tipo, i); setResp([...resp, pregunta.tipo]); })} />)}</>
            : <><Text style={[s.h2, { marginTop: 24 }]}>Listo, gracias</Text>{mio && <Etiquetas c={mio} />}<Boton t="Actualizar mis respuestas" onPress={() => setResp([])} /></>}
          <View style={{ height: 16 }} />
          <Boton t="Ya me bajé" off={ocupado} onPress={() => hacer(async () => { await terminar(en, 'bajaste'); await refrescar(); })} />
        </> : <>
          {viaje?.fin && <View style={s.fin}><Text style={s.h2}>{FIN[viaje.fin]}, y ya no compartes nada</Text>
            <Boton fuerte={!!sigue} t={sigue ? `Seguir a ${a.nombre}` : 'Entendido'} onPress={() => hacer(async () => { if (sigue) ruta(sigue, a); await olvidar(); await refrescar(); })} /></View>}
          {vienen[0] && <Etiquetas c={vienen[0].c} />}
          {dudas.length ? <><Text style={s.h2}>¿En cuál vas?</Text>
            {dudas.map((c) => <Boton key={c.s.linea} t={`Línea ${c.s.linea}, hacia ${c.s.hacia}`} off={ocupado} onPress={() => hacer(() => arrancar(c))} />)}
            <Boton t="En ninguna" onPress={() => setDudas([])} /></>
            : t && <Boton fuerte t={ocupado ? 'Buscando tu ubicación…' : 'Ya me subí'} off={ocupado} onPress={meSubi} />}
          {tramos?.map((x, i) => <View key={i} style={s.tramo}><Chip linea={x.linea} /><View style={{ flex: 1 }}>
            <Text style={[s.txt, { fontWeight: '700' }]}>{i ? `Camina unos ${Math.max(10, Math.round(caminata(tramos[i - 1], x) / 10) * 10)} m a ${x.sube.nombre}` : `Sube en ${x.sube.nombre}`}</Text>
            <Text style={s.suave}>Hacia {sentido(x.linea, x.sentido).hacia}. Baja en {x.baja.nombre}.</Text></View></View>)}
          {vienen.length > 1 && <Text style={[s.h2, { marginTop: 20 }]}>Los que siguen</Text>}
          {vienen.slice(1, 5).map(({ c, seg }) => <View key={c.id} style={s.sig}>
            <Text style={s.sigN}>{minutos(seg)}</Text>
            <View style={{ flex: 1 }}><Text style={s.txt}>Cerca de {donde(c)}. {gente(c.personas)}.</Text><Etiquetas c={c} /></View></View>)}
        </>}
        <Text style={[s.suave, { marginTop: 28 }]}>App no oficial, en pruebas. Los tiempos son estimados.</Text>
      </View>
      {elige && <Elegir titulo={elige === 'de' ? '¿Dónde estás?' : '¿A dónde vas?'} gps={elige === 'de'} cerrar={() => setElige(null)}
        listo={(p) => { if (elige === 'de') ruta(p, p.id === a.id ? de : a); else ruta(p.id === de.id ? a : de, p); setElige(null); }} />}
    </ScrollView>
  );
}

function Principal() {
  const [listo, setListo] = useState<boolean | null>(null), [tab, setTab] = useState<'viaje' | 'lineas'>('viaje');
  const [lista, setLista] = useState<Camion[]>([]), [bajado, setBajado] = useState(0), [ahora, setAhora] = useState(Date.now()), [viaje, setViaje] = useState<Estado | null>(null);
  useEffect(() => { servidor.conexion().then((c) => setListo(!!c)); }, []);
  const refrescar = useCallback(async () => {
    setViaje(await leer());
    try { setLista(await servidor.camiones()); setBajado(Date.now()); } catch {} // tras 90 s sin datos la pantalla lo dice
    setAhora(Date.now());
  }, []);
  useEffect(() => {
    if (!listo) return;
    let vivo = true, reloj: ReturnType<typeof setTimeout>;
    const ciclo = async () => { if (AppState.currentState === 'active') await refrescar(); if (vivo) reloj = setTimeout(ciclo, 5000); };
    ciclo();
    return () => { vivo = false; clearTimeout(reloj); };
  }, [listo, refrescar]);
  if (listo === null) return null;
  if (!listo) return <Conectar listo={() => setListo(true)} />;
  const conectado = ahora - bajado < 90000;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, display: tab === 'viaje' ? 'flex' : 'none' }}><Viaje {...{ lista, bajado, ahora, viaje, refrescar }} /></View>
      {tab === 'lineas' && <View style={{ flex: 1 }}><Lineas lista={conectado ? lista : []} conectado={conectado} /></View>}
      <SafeAreaView edges={['bottom']} style={s.tabs}>
        {([['viaje', 'Viaje'], ['lineas', 'Líneas']] as const).map(([k, n]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={s.tab}><Text style={[s.tabT, tab === k && { color: AZUL, fontWeight: '800' }]}>{n}</Text></Pressable>))}
      </SafeAreaView>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: '#111a3d' }} edges={['top', 'left', 'right']}>
      <StatusBar style="light" /><View style={{ flex: 1, backgroundColor: '#fff' }}><Principal /></View>
    </SafeAreaView></SafeAreaProvider>
  );
}
