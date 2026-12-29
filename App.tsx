import './src/viaje'; // registra la tarea de ubicación antes que nada
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { reloadAppAsync } from 'expo';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Conectar } from './src/Conectar';
import { Elegir } from './src/Elegir';
import { Escena } from './src/Escena';
import { Lineas, type Vista } from './src/Lineas';
import { abreEn, deGuardadas, Fila, misma, ParadasRuta, paraGuardar, RutaAbierta, tituloDe, type Abierta } from './src/Rutas';
import { MapaLinea } from './src/MapaLinea';
import { Flotante, Reportes } from './src/Reportes';
import { deTuViaje, type Reporte } from './src/tiposReporte';
import { enEstacion, esAlimentadora, rango } from './src/alimentadoras';
import { faltan, indice, llegada, minutos, porDonde, type Camion } from './src/linea';
import { aPie, caminata, detectar, duracion, hayServicio, HORARIO, enLinea, juntar, medidosDe, nombre, numero, parada, paradaCercana, planear, recorte, rumbo, rutaDesde, sentido, sirven, velBase, CICLO, yaCiclo, type Candidata, type Medidos, type Parada, type Tramo } from './src/red';
import * as servidor from './src/servidor';
import * as version from './src/version';
import { Franja, Boton, Chip, COLOR, Etiquetas, gente, PREGUNTAS, Text, texto, useTema } from './src/ui';
import { leer, olvidar, revivir, subir, terminar, ubicar, ubicarCallado, type Estado } from './src/viaje';

type Lugar = 'casa' | 'trabajo';
const LUGARES = [['casa', 'Casa'], ['trabajo', 'Trabajo']] as const;
const TITULO = { de: '¿Dónde estás?', a: '¿A dónde vas?', casa: '¿Qué parada queda cerca de tu casa?', trabajo: '¿Qué parada queda cerca de tu trabajo?' };
const redondo = (m: number) => Math.max(10, Math.round(m / 10) * 10);
const FIN = { llegaste: 'Llegaste', saliste: 'Te alejaste de la ruta', bajaste: 'Te bajaste' };

function Viaje({ reportes, dondeSube, lista, bajado, ahora, viaje, refrescar, medidos, nueva, despues, mias, abrir }: { mias: Abierta[]; abrir: (x: Abierta) => void; reportes: Reporte[]; dondeSube: (t: Tramo | null) => void; nueva: string | null; despues: () => void; medidos: Medidos; lista: Camion[]; bajado: number; ahora: number; viaje: Estado | null; refrescar: () => Promise<void> }) {
  const { s, c } = useTema(), arriba = useSafeAreaInsets().top;
  const [de, setDe] = useState<Parada>(parada('1|18 Poniente')!), [a, setA] = useState<Parada>(parada('1|Universidad Tecnológica')!);
  const [elige, setElige] = useState<null | 'de' | 'a' | Lugar>(null), [dudas, setDudas] = useState<Candidata[]>([]);
  const [resp, setResp] = useState<string[]>([]), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  const [lugares, setLugares] = useState<Partial<Record<Lugar, string>>>({}), [editar, setEditar] = useState(false), [cerca, setCerca] = useState(false), [paso, setPaso] = useState<number | null>(null), [completa, setCompleta] = useState(false), [alim, setAlim] = useState(false);
  const actual = useRef({ de, a, viaje, elige }); actual.current = { de, a, viaje, elige };
  const tocada = useRef(0); // última vez que la ruta cambió, a mano o sola
  const acomodar = async (y?: Parada) => {
    const p = await ubicarCallado(), x = actual.current;
    if (!p || x.elige || (x.viaje && !y)) return;
    const r = rutaDesde(p, x.de, y ?? x.a);
    if (r && (!y || r[1].id === y.id)) { ruta(...r); setCerca(true); } // si tocaste Casa estando en casa, no la voltea
  };
  useEffect(() => {
    (async () => {
      const [r, l] = await Promise.all(['ruta2', 'lugares'].map((k) => AsyncStorage.getItem(k)));
      if (l) setLugares(JSON.parse(l));
      const [x, y] = r ? JSON.parse(r).map(parada) : [];
      if (x && y) { setDe(x); setA(y); actual.current = { ...actual.current, de: x, a: y }; }
      actual.current.viaje = await leer();
      acomodar();
    })();
    // Al volver después de un rato, la ruta vieja ya no sirve de mucho.
    const o = AppState.addEventListener('change', (e) => { if (e === 'active' && Date.now() - tocada.current > 20 * 60000) acomodar(); });
    return () => o.remove();
  }, []);
  useEffect(() => { setResp([]); }, [viaje?.viaje.id]);
  const tramos = useMemo(() => planear(de, a), [de, a]);

  const ruta = (x: Parada, y: Parada) => { tocada.current = Date.now(); setCerca(false); setDe(x); setA(y); setDudas([]); setError(''); AsyncStorage.setItem('ruta2', JSON.stringify([x.id, y.id])); };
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

  const irA = (k: Lugar) => {
    const y = lugares[k] && parada(lugares[k]);
    if (!y || editar) { setEditar(false); setElige(k); return; }
    if (y.id === a.id) return;
    ruta(y.id === de.id ? a : de, y);
    acomodar(y);
  };
  const elegida = (p: Parada) => {
    if (elige === 'de') ruta(p, p.id === a.id ? de : a);
    else if (elige === 'a') ruta(p.id === de.id ? a : de, p);
    else if (elige) { const l = { ...lugares, [elige]: p.id }; setLugares(l); AsyncStorage.setItem('lugares', JSON.stringify(l)); if (p.id !== a.id) ruta(p.id === de.id ? a : de, p); }
    setElige(null);
  };

  const viejo = (ahora - bajado) / 1000, t = tramos?.[0];
  const vienen = viejo > 90 || !t ? [] : sirven(t).flatMap(({ s, sube }) => lista.filter((c) => c.linea === s.linea && c.sentido === s.sentido)
    .map((c) => ({ c, meta: sube.metros, seg: llegada({ ...c, hace: c.hace + viejo }, sube.metros, medidosDe(medidos, s.linea, s.sentido), velBase(s.linea)) })))
    .filter((x): x is { c: Camion; meta: number; seg: number } => x.seg !== null).sort((x, y) => x.seg - y.seg);
  const en = viaje && !viaje.fin ? viaje : null, v = en?.viaje;
  const ali = !!v && esAlimentadora(v.linea), son = ali ? 'parada' : 'estación', varias = ali ? 'paradas' : 'estaciones';
  const falta = en && v ? faltan(en.metros, v.destino, sentido(v.linea, v.sentido).estaciones) : 0;
  const mio = en && v && lista.filter((c) => c.sentido === v.sentido).map((c) => ({ c, m: enLinea(c, v.linea) })).filter((x): x is { c: Camion; m: number } => x.m !== null).sort((x, y) => Math.abs(x.m - en.metros) - Math.abs(y.m - en.metros))[0]?.c;
  const pregunta = PREGUNTAS.find((p) => !resp.includes(p.tipo)), hayReportes = !!mio && PREGUNTAS.some((p) => mio.reportes[p.tipo]);
  const donde = (c: Camion) => porDonde(c.metros, sentido(c.linea, c.sentido).estaciones);
  const dura = `${Math.max(1, Math.round(duracion(tramos ?? [], medidos) / 60))} min`, faltaCamion = vienen[0] && t ? faltan(vienen[0].c.metros, vienen[0].meta, sentido(vienen[0].c.linea, vienen[0].c.sentido).estaciones) : 0;
  const cerrado = !!t && !vienen[0] && !hayServicio(t.linea, ahora);
  const grande = en && v ? (ali ? rango : minutos)(llegada({ metros: en.metros, hace: 0, velocidad: mio?.velocidad ?? null }, v.destino, medidosDe(medidos, v.linea, v.sentido), velBase(v.linea)) ?? 0) : !t ? 'A pie' : vienen[0] ? minutos(vienen[0].seg) : cerrado ? `${HORARIO[t.linea][0]}:00` : dura;
  const rotulo = v || !t || vienen[0] ? '' : cerrado ? `La Línea ${numero(t.linea)} empieza a las` : 'Tu viaje dura unos';
  const detalle = v ? `para ${v.parada}. ${falta === 1 ? `Falta 1 ${son}` : `Faltan ${falta} ${varias}`}.`
    : !t ? 'Esas dos paradas están a unos pasos.'
    : vienen[0] ? `${donde(vienen[0].c)}, ${faltaCamion > 1 ? `le faltan ${faltaCamion} estaciones` : faltaCamion ? 'le falta 1 estación' : 'ya casi llega'}. ${gente(vienen[0].c.personas)}.`
    : cerrado ? `Corre de ${HORARIO[t.linea][0]}:00 a ${HORARIO[t.linea][1]}:00. Tu viaje dura unos ${dura}.`
    : `Más la espera. ${viejo > 90 ? 'No hay conexión para ver los camiones.' : `Ahora nadie comparte uno que venga hacia ti.${paso === null ? '' : ` El último pasó por ${t.sube.nombre} hace ${paso < 90 ? '1 min' : paso < 5400 ? `${Math.round(paso / 60)} min` : `${Math.round(paso / 3600)} h`}.`}`}`;
  // Hace cuánto pasó el último, solo cuando no viene ninguno.
  const solo = !v && !vienen[0] && viejo <= 90 && t ? sirven(t).map(({ s, sube }) => `${s.linea}|${s.sentido}|${sube.metros}`).join() : '';
  useEffect(() => {
    setPaso(null);
    if (!solo) return;
    let vivo = true;
    const ver = () => { Promise.all(solo.split(',').map((x) => { const [l, d, m] = x.split('|').map(Number); return servidor.ultimoPaso(l, d, m); })).then((r) => { const x = r.filter((n) => n !== null); if (vivo) setPaso(x.length ? Math.min(...x) : null); }).catch(() => {}); };
    ver();
    const reloj = setInterval(ver, 60000);
    return () => { vivo = false; clearInterval(reloj); };
  }, [solo]);
  const est = v ? sentido(v.linea, v.sentido).estaciones : vienen[0] ? sentido(vienen[0].c.linea, vienen[0].c.sentido).estaciones : [], meta = v ? v.destino : vienen[0]?.meta ?? 0, va = en ? en.metros : vienen[0]?.c.metros;
  const linea = numero(v?.linea ?? t?.linea ?? 1), lejos = va === undefined ? null : Math.max(0, indice(meta, est) - indice(va, est)), lleno = (en ? mio || undefined : vienen[0]?.c)?.reportes.lleno?.valor;
  // El mapa de tu viaje: solo tu tramo, con el camión que viene si ya anda cerca.
  const recorta = en && v ? ali ? undefined : recorte(v.linea, v.sentido, v.parada, undefined, en.metros) : t ? recorte(vienen[0]?.c.linea ?? t.linea, t.sentido, t.baja.nombre, t.sube.nombre, vienen[0]?.c.metros) : undefined;
  const corto = completa ? undefined : recorta, enTotal = viejo > 90 ? 0 : lista.filter((x) => numero(x.linea) === linea).length;
  const lejosT = <Text style={s.suave}>A tu camión le faltan {faltaCamion} estaciones para {t?.sube.nombre}.</Text>;
  const parado = v ? null : t ?? null, cual = parado && `${parado.linea}|${parado.sentido}|${parado.sube.nombre}`;
  useEffect(() => { dondeSube(parado); }, [cual]);
  // Tras un transbordo, propone seguir desde donde te dejó el camión.
  const dejo = viaje?.fin !== 'llegaste' ? undefined : !esAlimentadora(viaje.viaje.linea) ? parada(`${numero(viaje.viaje.linea)}|${viaje.viaje.parada}`) : (() => {
    const e = sentido(viaje.viaje.linea, viaje.viaje.sentido).estaciones.find((x) => x.metros === viaje.viaje.destino), x = e && paradaCercana([e.lat, e.lon]);
    return x && x.d < 300 ? x.q : undefined;
  })(), conectan = v ? [] : enEstacion(a.id), vivo = { lista, viejo, medidos };
  const sigue = dejo && dejo.id !== a.id && planear(dejo, a) ? dejo : undefined;

  const caja = (k: 'de' | 'a') => { const p = k === 'de' ? de : a; return (
    <View style={{ flex: 1 }}>
      <Text style={s.rotulo}>{k === 'a' ? 'Voy a' : cerca ? 'Cerca de ti' : 'Estoy en'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${k === 'a' ? 'Voy a' : 'Estoy en'} ${p.nombre}, Línea ${p.linea}. Toca para cambiar`} style={s.sel} onPress={() => setElige(k)}>
        <Chip linea={p.linea} lado={22} /><Text style={s.selT} numberOfLines={2}>{p.nombre}</Text>
      </Pressable>
    </View>); };

  return (
    <View style={{ flex: 1 }}><ScrollView contentContainerStyle={{ paddingBottom: 70 }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[linea], paddingTop: arriba + 14 }]}>
        <Text style={s.marca}>{v ? `${nombre(v.linea)} hacia ${sentido(v.linea, v.sentido).hacia}` : 'Ya viene'}</Text>
        {!v && <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 12 }}>
            {caja('de')}
            <Pressable accessibilityRole="button" accessibilityLabel="Invertir origen y destino" onPress={() => ruta(a, de)} style={[s.contorno, { width: 44, minHeight: 50, paddingHorizontal: 0 }]}>
              <Svg width={22} height={22} viewBox="0 0 22 22"><Path d="M3 7h15M14 3l4 4-4 4M19 15H4M8 11l-4 4 4 4" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </Pressable>
            {caja('a')}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {LUGARES.map(([k, n]) => { const aqui = !!lugares[k] && lugares[k] === a.id && !editar; return (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: aqui }} onPress={() => irA(k)} style={[s.contorno, aqui && { backgroundColor: '#ffffff33' }]}>
                <Text style={s.contornoT}>{editar ? `Cambiar ${n}` : lugares[k] ? n : `Agregar ${n}`}</Text></Pressable>); })}
            {(lugares.casa || lugares.trabajo) && <Pressable accessibilityRole="button" onPress={() => setEditar(!editar)} style={[s.contorno, { borderColor: 'transparent' }]}><Text style={s.contornoT}>{editar ? 'Listo' : 'Editar'}</Text></Pressable>}
          </View></>}
        <View style={{ marginTop: 16 }}>
          {!!rotulo && <Text style={s.rotulo}>{rotulo}</Text>}
          <Text style={s.num} accessibilityLiveRegion="polite">{grande}</Text>
          <Text style={s.det}>{detalle}</Text>
        </View>
        {(v || t) && <Escena linea={linea} faltan={lejos} lleno={lleno} fin={v?.parada ?? t!.sube.nombre} />}
      </View>
      <View style={s.cuerpo}>
        {!!error && <Text style={s.aviso}>{error}</Text>}
        {nueva && !v && <View style={[s.boton, { gap: 10, paddingVertical: 14, marginBottom: 6 }]}>
          <View><Text style={[s.txt, { fontWeight: '800' }]}>Ya salió la versión {nueva}</Text><Text style={s.suave}>Se instala encima, no pierdes nada.</Text></View>
          <View style={{ flexDirection: 'row', gap: 8 }}><Boton centro style={{ flex: 1 }} t="Descargar" onPress={() => { version.descargar().catch(() => setError('No se pudo abrir la página de descarga.')); }} /><Boton centro style={{ flex: 1 }} t="Luego" onPress={despues} /></View></View>}
        {en && v ? <>
          {falta <= 2 && <Text style={s.aviso}>Prepárate, ya casi es tu parada.</Text>}
          <Text style={s.h2}>{en.enviado && ahora - en.enviado < 60000 ? 'Estás compartiendo este camión' : 'Buscando señal para compartir'}</Text>
          {en.enviado && <Text style={s.suave}>Última posición enviada hace {Math.max(1, Math.round((ahora - en.enviado) / 1000)) < 90 ? `${Math.max(1, Math.round((ahora - en.enviado) / 1000))} s` : `${Math.round((ahora - en.enviado) / 60000)} min`}.</Text>}
          <Text style={s.suave}>Los demás ven el camión, nunca a ti. {v.avisa ? 'Puedes apagar la pantalla o cerrar la app: te avisamos antes de tu parada.' : 'Puedes apagar la pantalla, pero sin permiso de notificaciones no te podemos avisar antes de tu parada.'}</Text>
          <View style={s.corte}>{pregunta ? <><View><Text style={s.h2}>{pregunta.texto}</Text><Text style={s.suave}>Opcional. Le sirve a los que esperan.</Text></View>
            {pregunta.op.map((o, i) => <Boton key={o} t={o} off={ocupado || !en.enviado} onPress={() => hacer(async () => { await servidor.reportar(v.id, pregunta.tipo, i); setResp([...resp, pregunta.tipo]); })} />)}
            <Pressable accessibilityRole="button" accessibilityLabel="Saltar esta pregunta" disabled={ocupado} onPress={() => setResp([...resp, pregunta.tipo])} style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}><Text style={[s.botonT, { color: c.linea(linea) }]}>Saltar</Text></Pressable></>
            : <><Text style={s.h2}>Listo, gracias</Text><Text style={s.txt}>{hayReportes ? 'Esto ven los que esperan más adelante:' : 'Tu camión se sigue compartiendo, aunque no contestes.'}</Text>{mio && <Etiquetas c={mio} />}<Boton centro t={hayReportes ? 'Actualizar mis respuestas' : 'Contestar las preguntas'} onPress={() => setResp([])} /></>}</View>
          <Boton centro style={{ marginTop: 10 }} t="Ya me bajé" off={ocupado} onPress={() => hacer(async () => { await terminar(en, 'bajaste'); await refrescar(); })} />
        </> : <>
          {viaje?.fin && <View style={{ gap: 10, marginBottom: 16 }}><Text style={s.h2}>{FIN[viaje.fin]}, y ya no compartes nada</Text>
            <Boton centro linea={sigue && linea} t={sigue ? `Seguir a ${a.nombre}` : 'Entendido'} onPress={() => hacer(async () => { if (sigue) ruta(sigue, a); await olvidar(); await refrescar(); })} /></View>}
          {vienen[0] && <Etiquetas c={vienen[0].c} />}
          {dudas.length ? <><Text style={s.h2}>¿En cuál vas?</Text>
            {dudas.map((c) => <Boton key={c.s.linea} t={`Línea ${numero(c.s.linea)}, hacia ${c.s.hacia}`} off={ocupado} onPress={() => hacer(() => arrancar(c))} />)}
            <Boton t="En ninguna" onPress={() => setDudas([])} /></>
            : t && <Boton linea={linea} t={ocupado ? 'Buscando tu ubicación…' : vienen[0] ? 'Ya me subí a este camión' : 'Ya me subí'} off={ocupado} onPress={meSubi} />}
          {vienen[0] && tramos && <Text style={s.suave}>Una vez arriba, tu viaje dura unos {dura}.</Text>}
          {tramos?.map((x, i) => <View key={i} style={s.tramo}><Chip linea={x.linea} /><View style={{ flex: 1 }}>
            <Text style={[s.txt, { fontWeight: '800' }]}>{i ? numero(tramos[i - 1].linea) === numero(x.linea) ? `${tramos[i - 1].linea === x.linea ? 'Cambia de sentido' : `Cambia al que va a ${sentido(x.linea, x.sentido).hacia}`} en ${x.sube.nombre}${caminata(tramos[i - 1], x) < 20 ? '' : `, a unos ${redondo(caminata(tramos[i - 1], x))} m`}` : caminata(tramos[i - 1], x) < 20 ? `Ahí mismo, cambia a la Línea ${numero(x.linea)}` : `Camina unos ${redondo(caminata(tramos[i - 1], x))} m a ${x.sube.nombre}` : aPie(de, x.sube) >= 20 ? `Camina unos ${redondo(aPie(de, x.sube))} m a ${x.sube.nombre}` : `Sube en ${x.sube.nombre}`}</Text>
            <Text style={s.suave}>Hacia {rumbo(x)}. Baja en {x.baja.nombre}{i === tramos.length - 1 && aPie(a, x.baja) >= 20 ? ` y camina unos ${redondo(aPie(a, x.baja))} m a ${a.nombre}` : ''}.</Text></View></View>)}
          {!!tramos && (tramos.length > 1 || aPie(de, tramos[0].sube) >= 20 || aPie(a, tramos.at(-1)!.baja) >= 20) && <Text style={[s.suave, { marginTop: 4 }]}>Si hay que cruzar, usa el puente peatonal o el semáforo.</Text>}
          {t && <Reportes lista={viejo > 90 ? [] : deTuViaje(reportes, tramos!)} />}
          {vienen.length > 1 && <Text style={[s.h2, { marginTop: 14, marginBottom: 2 }]}>Los que siguen</Text>}
          {vienen.slice(1, 5).map(({ c, seg }) => <View key={c.id} style={s.sig}>
            <Text style={s.sigN}>{minutos(seg)}</Text>
            <View style={{ flex: 1 }}><Text style={[s.txt, { fontWeight: '800' }]}>{donde(c)}</Text><Text style={[s.suave, { marginBottom: 6 }]}>{gente(c.personas)}.</Text><Etiquetas c={c} /></View></View>)}
        </>}
        {!v && mias.length > 0 && <View style={{ marginTop: 18 }}><Text style={[s.h2, { marginBottom: 8 }]}>Tus alimentadoras</Text>
          {mias.map((x) => { const y = tituloDe(x); return <Fila key={`${x.id}|${x.sentido}|${x.sube}|${x.baja}`} {...y} {...{ x, vivo, abrir }} />; })}</View>}
        {conectan.length > 0 && <View style={{ marginTop: 18 }}><Boton centro t={alim ? 'Ocultar alimentadoras' : `${conectan.length === 1 ? 'Hay 1 alimentadora' : `Hay ${conectan.length} alimentadoras`} en ${a.nombre}`} onPress={() => setAlim(!alim)} />
          {alim && <View style={{ marginTop: 10 }}>{conectan.map((r) => <Fila key={r.id} r={r} x={abreEn(r, [a.lat, a.lon])} {...{ vivo, abrir }} />)}</View>}</View>}
        {v && ali ? <><Text style={[s.h2, { marginTop: 22 }]}>Lo que te falta</Text>
          <ParadasRuta s={sentido(v.linea, v.sentido)} {...(() => { const e = sentido(v.linea, v.sentido).estaciones, baja = e.findIndex((x) => x.metros === v.destino), a = baja < 0 ? e.length - 1 : baja; return { de: Math.min(a, Math.floor(indice(en!.metros, e))), a, marcas: [a] }; })()} lista={viejo > 90 ? [] : lista} mio={mio?.id} /></> : <>
        <Text style={[s.h2, { marginTop: 22 }]}>{corto ? `Tu tramo de la Línea ${linea}` : `Línea ${linea} en este momento`}</Text>
        {corto?.lejos && !t?.sentido && lejosT}
        <MapaLinea linea={linea} solo={corto} lista={viejo > 90 ? [] : lista} marcas={v ? [v.parada] : [t?.sube.nombre, t?.baja.nombre].filter((x) => x !== undefined)} mio={(en ? mio || undefined : vienen[0]?.c)?.id} />
        {corto?.lejos && !!t?.sentido && lejosT}
        {recorta && <Boton centro style={{ marginTop: 8 }} t={completa ? 'Ver solo tu tramo' : `Ver la línea completa${enTotal ? `, ${enTotal === 1 ? '1 camión' : `${enTotal} camiones`}` : ''}`} onPress={() => setCompleta(!completa)} />}</>}
        <Text style={[s.suave, { marginTop: 22 }]}>App no oficial, en pruebas. Los tiempos son estimados.</Text>
      </View>
      {elige && <Elegir titulo={TITULO[elige]} gps={elige !== 'a'} cerrar={() => setElige(null)} listo={elegida} />}
    </ScrollView><Franja linea={linea} /></View>
  );
}

function Principal() {
  const { s, c } = useTema(), [medidos, setMedidos] = useState<Medidos>({}), medido = useRef(0);
  const [nueva, setNueva] = useState<string | null>(null), buscado = useRef(0);
  const [sube, dondeSube] = useState<Tramo | null>(null), [reportes, setReportes] = useState<Reporte[]>([]), visto = useRef(0);
  const verReportes = useCallback(async () => { visto.current = Date.now(); try { setReportes(await servidor.reportesParada()); } catch { visto.current = 0; } }, []);
  const [listo, setListo] = useState<boolean | null>(null), [tab, setTab] = useState<'viaje' | 'lineas'>('viaje');
  const [vista, ver] = useState<Vista>({ linea: 1 }), [abierta, setAbierta] = useState<(Abierta & { desde: 'viaje' | 'lineas' }) | null>(null), [mias, setMias] = useState<Abierta[]>([]);
  useEffect(() => { AsyncStorage.getItem('alimentadoras').then((x) => { if (x) setMias(deGuardadas(JSON.parse(x))); }).catch(() => {}); }, []);
  const abrir = useCallback((x: Abierta) => { setAbierta((y) => ({ ...x, desde: y?.desde ?? tab })); setTab('lineas'); }, [tab]), cerrar = useCallback(() => { if (abierta) setTab(abierta.desde); setAbierta(null); }, [abierta]);
  const guardar = () => { if (!abierta) return; const { desde, ...x } = abierta, l = mias.some((y) => misma(y, x)) ? mias.filter((y) => !misma(y, x)) : [...mias, x]; setMias(l); AsyncStorage.setItem('alimentadoras', JSON.stringify(paraGuardar(l))); };
  const [lista, setLista] = useState<Camion[]>([]), [bajado, setBajado] = useState(0), [ahora, setAhora] = useState(Date.now()), [viaje, setViaje] = useState<Estado | null>(null);
  useEffect(() => { servidor.conexion().then((c) => setListo(!!c)); revivir().catch(() => {}); }, []);
  const refrescar = useCallback(async () => {
    if (Date.now() - medido.current > 30 * 60000) { medido.current = Date.now(); servidor.tiempos().then(setMedidos).catch(() => { medido.current = 0; }); }
    if (Date.now() - buscado.current > 6 * 3600000) { buscado.current = Date.now(); version.buscar().then(setNueva).catch(() => {}); }
    if (Date.now() - visto.current > 30000) verReportes();
    const v = await leer();
    if (yaCiclo() !== CICLO && (!v || v.fin)) return void reloadAppAsync(); // cambió el recorrido con la app abierta
    setViaje(v);
    try { setLista(juntar(await servidor.camiones())); setBajado(Date.now()); } catch {} // tras 90 s sin datos la pantalla lo dice
    setAhora(Date.now());
  }, [verReportes]);
  useEffect(() => {
    if (!listo) return;
    let vivo = true, reloj: ReturnType<typeof setTimeout>;
    const ciclo = async () => { if (AppState.currentState === 'active') await refrescar(); if (vivo) reloj = setTimeout(ciclo, 5000); };
    ciclo();
    return () => { vivo = false; clearTimeout(reloj); };
  }, [listo, refrescar]);
  if (listo === null) return null;
  if (!listo) return <Conectar listo={() => setListo(true)} />;
  const conectado = ahora - bajado < 90000, vivo = { lista, viejo: (ahora - bajado) / 1000, medidos }, enViaje = !!viaje && !viaje.fin;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, display: tab === 'viaje' ? 'flex' : 'none' }}><Viaje {...{ lista, bajado, ahora, viaje, refrescar, medidos, nueva, reportes, dondeSube, mias, abrir }} despues={() => { if (nueva) version.luego(nueva); setNueva(null); }} /></View>
        {tab === 'lineas' && <View style={{ flex: 1 }}>{abierta ? <RutaAbierta key={abierta.id} x={abierta} {...{ vivo, abrir, cerrar, guardar }} ocupada={enViaje} guardada={mias.some((y) => misma(y, abierta))} arranco={async () => { await refrescar(); setAbierta(null); setTab('viaje'); }} />
          : <Lineas {...{ vista, ver, abrir, vivo, conectado }} reportes={conectado ? reportes : []} />}</View>}
        {!(abierta && tab === 'lineas') && <Flotante tramo={sube} viajando={enViaje} reportes={conectado ? reportes : []} refrescar={verReportes} />}
      </View>
      <SafeAreaView edges={['bottom']} style={s.tabs}>
        {([['viaje', 'Viaje'], ['lineas', 'Líneas']] as const).map(([k, n]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => { if (k === 'lineas' && tab === k) setAbierta(null); setTab(k); }} style={s.tab}><Text style={[s.tabT, tab === k && { color: c.linea(1), fontWeight: '800' }]}>{n}</Text></Pressable>))}
      </SafeAreaView>
    </View>
  );
}

function Fondo() {
  const { c } = useTema();
  return <SafeAreaView style={{ flex: 1, backgroundColor: c.fondo }} edges={['left', 'right']}><StatusBar style="light" /><Principal /></SafeAreaView>;
}
export default function App() {
  return <SafeAreaProvider><Fondo /></SafeAreaProvider>;
}
