import './src/viaje'; // registra la tarea de ubicación antes que nada
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { reloadAppAsync } from 'expo';
import { AppState, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Conectar } from './src/Conectar';
import { Elegir } from './src/Elegir';
import { Escena } from './src/Escena';
import { Icono } from './src/Icono';
import { Lineas, type Vista } from './src/Lineas';
import { abreEn, deGuardadas, Fila, misma, ParadasRuta, paraGuardar, RutaAbierta, tituloDe, tramoDe, type Abierta } from './src/Rutas';
import { Mapa } from './src/Mapa';
import { MapaLinea } from './src/MapaLinea';
import { Flotante, Reportes } from './src/Reportes';
import { deTuViaje, type Reporte } from './src/tiposReporte';
import { abordar, enEstacion, esAlimentadora, rango } from './src/alimentadoras';
import { acomoda, combinar, dondeQuedaste, lugar, opciones, tarda } from './src/combinar';
import { distancia, faltan, indice, llegada, minutos, porDonde, type Camion, type Punto } from './src/linea';
import { aPie, caminata, detectar, hayServicio, HORARIO, enLinea, juntar, medidosDe, nombre, numero, parada, planear, recorte, rumbo, sentido, velBase, CICLO, yaCiclo, type Candidata, type Medidos, type Parada, type Tramo } from './src/red';
import { guardarCiclo } from './src/fecha';
import * as novedades from './src/novedades';
import * as servidor from './src/servidor';
import { Tira } from './src/Tira';
import * as version from './src/version';
import { ALIM, Franja, Boton, Campos, Chip, COLOR, Dato, Etiquetas, Loseta, Paso, Pill, Nota, PREGUNTAS, Text, texto, Toca, useTema } from './src/ui';
import { leer, olvidar, revivir, subir, terminar, ubicar, ubicarCallado, type Estado } from './src/viaje';

type Tab = 'viaje' | 'mapa' | 'lineas';
type Lugar = 'casa' | 'trabajo';
type Pide = { k: 'de' | 'a'; p: Parada }; // lo que se eligió en el mapa
const LUGARES = [['casa', 'Casa'], ['trabajo', 'Trabajo']] as const;
const TITULO = { de: '¿Dónde estás?', a: '¿A dónde vas?', casa: '¿Qué parada queda cerca de tu casa?', trabajo: '¿Qué parada queda cerca de tu trabajo?' };
const redondo = (m: number) => Math.max(10, Math.round(m / 10) * 10);
const FIN = { llegaste: 'Llegaste', saliste: 'Te alejaste de la ruta', bajaste: 'Te bajaste' };

function Viaje({ aviso, cerrarAviso, reportes, dondeSube, lista, bajado, ahora, viaje, refrescar, medidos, nueva, despues, mias, abrir, pide }: { pide: Pide | null; aviso: servidor.Aviso | null; cerrarAviso: () => void; mias: Abierta[]; abrir: (x: Abierta) => void; reportes: Reporte[]; dondeSube: (t: Tramo | null) => void; nueva: string | null; despues: () => void; medidos: Medidos; lista: Camion[]; bajado: number; ahora: number; viaje: Estado | null; refrescar: () => Promise<void> }) {
  const { s, c } = useTema(), arriba = useSafeAreaInsets().top;
  const [de, setDe] = useState<Parada>(parada('1|18 Poniente')!), [a, setA] = useState<Parada>(parada('1|Universidad Tecnológica')!);
  const [elige, setElige] = useState<null | 'de' | 'a' | Lugar>(null), [dudas, setDudas] = useState<Candidata[]>([]);
  const [resp, setResp] = useState<string[]>([]), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  const [lugares, setLugares] = useState<Partial<Record<Lugar, string>>>({}), [cerca, setCerca] = useState<Punto | null>(null), [soloLineas, setSoloLineas] = useState(false), [paso, setPaso] = useState<number | null>(null), [mapa, setMapa] = useState<'no' | 'tramo' | 'linea'>('no'), [alim, setAlim] = useState(false);
  const actual = useRef({ de, a, viaje, elige }); actual.current = { de, a, viaje, elige };
  const rollo = useRef<ScrollViewInstance>(null), tocada = useRef(0); // última vez que la ruta cambió, a mano o sola
  const acomodar = async (y?: Parada) => {
    const p = await ubicarCallado(), x = actual.current;
    if (!p || x.elige || (x.viaje && !y)) return;
    const r = acomoda(p, x.de, y ?? x.a);
    if (r && (!y || r[1].id === y.id)) { ruta(...r); setCerca(p); } // si tocaste Casa estando en casa, no la voltea
  };
  useEffect(() => {
    (async () => {
      const [r, l, solo] = await Promise.all(['ruta2', 'lugares', 'soloLineas'].map((k) => AsyncStorage.getItem(k)));
      if (l) setLugares(JSON.parse(l));
      setSoloLineas(!!solo);
      const [x, y] = r ? JSON.parse(r).map(lugar) : [];
      if (x && y) { setDe(x); setA(y); actual.current = { ...actual.current, de: x, a: y }; }
      actual.current.viaje = await leer();
      acomodar();
    })();
    // Al volver después de un rato, la ruta vieja ya no sirve de mucho.
    const o = AppState.addEventListener('change', (e) => { if (e === 'active' && Date.now() - tocada.current > 20 * 60000) acomodar(); });
    return () => o.remove();
  }, []);
  useEffect(() => { setResp([]); }, [viaje?.viaje.id]);
  const porLinea = useMemo(() => planear(de, a), [de, a]);
  const pegadas = distancia([de.lat, de.lon], [a.lat, a.lon]) <= 300;
  // Otra manera de llegar, con alimentadoras, cuando de verdad conviene. Si sabemos dónde estás, desde ahí y no desde la estación.
  const mezcla = useMemo(() => (porLinea || !pegadas ? combinar(cerca ?? [de.lat, de.lon], a, cerca ? 1500 : 300) : null), [de, a, cerca, porLinea]);
  const mixto = !!mezcla && (!porLinea || !soloLineas), tramos = mixto ? mezcla : porLinea, desde = mixto && cerca ? { nombre: '', lat: cerca[0], lon: cerca[1] } : de;
  const prefiere = (lineas: boolean) => { setSoloLineas(lineas); setDudas([]); setError(''); if (lineas) AsyncStorage.setItem('soloLineas', '1'); else AsyncStorage.removeItem('soloLineas'); };

  const ruta = (x: Parada, y: Parada) => { tocada.current = Date.now(); setCerca(null); setDe(x); setA(y); setDudas([]); setError(''); AsyncStorage.setItem('ruta2', JSON.stringify([x.id, y.id])); };
  const fijado = useRef(0); // cuándo elegiste en el mapa de dónde sales: por un rato no se cambia por donde estás
  useEffect(() => {
    if (!pide) return;
    if (pide.k === 'de') { fijado.current = Date.now(); ruta(pide.p, pide.p.id === a.id ? de : a); }
    else { ruta(pide.p.id === de.id ? a : de, pide.p); if (Date.now() - fijado.current > 10 * 60000) acomodar(pide.p); }
    rollo.current?.scrollTo({ y: 0, animated: false });
  }, [pide]);
  const hacer = async (f: () => Promise<unknown>) => { setOcupado(true); setError(''); try { await f(); } catch (x) { setError(texto(x)); } setOcupado(false); };
  const arrancar = async (c: Candidata) => { setDudas([]); setResp([]); await subir(c); await refrescar(); };
  const meSubi = () => hacer(async () => {
    const l = await ubicar();
    if ((l.precision ?? 0) > 100) throw new Error('El GPS todavía no te ubica bien. Acércate a una ventana e intenta otra vez.');
    // Con alimentadoras se sigue el plan, tramo por tramo. Solo por líneas se busca primero la que llega directo.
    const deTramo = (t: Tramo): Candidata[] => (esAlimentadora(t.linea) ? opciones(t).flatMap((o) => abordar(o.s, o.sube, o.baja, l) ?? []) : detectar(l.punto, l.precision, t.baja));
    let c: Candidata[] = [];
    if (!mixto) c = detectar(l.punto, l.precision, a);
    for (const t of (mixto ? tramos : tramos?.slice(0, 1)) ?? []) if (!c.length) c = deTramo(t);
    if (!c.length) throw new Error(`Desde donde estás no pasa ${mixto ? 'un camión' : 'una línea'} que lleve a ${(tramos?.[0].baja ?? a).nombre}. Solo se comparte desde el camión.`);
    if (c.length === 1) await arrancar(c[0]); else setDudas(c);
  });

  const irA = (k: Lugar) => {
    const y = lugares[k] && lugar(lugares[k]);
    if (!y) { setElige(k); return; }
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
  const vienen = viejo > 90 || !t ? [] : opciones(t).flatMap(({ s, sube }) => lista.filter((c) => c.linea === s.linea && c.sentido === s.sentido)
    .map((c) => ({ c, meta: sube.metros, seg: llegada({ ...c, hace: c.hace + viejo }, sube.metros, medidosDe(medidos, s.linea, s.sentido), velBase(s.linea)) })))
    .filter((x): x is { c: Camion; meta: number; seg: number } => x.seg !== null).sort((x, y) => x.seg - y.seg);
  const en = viaje && !viaje.fin ? viaje : null, v = en?.viaje;
  const ali = esAlimentadora(v?.linea ?? t?.linea ?? 1), son = ali ? 'parada' : 'estación', varias = ali ? 'paradas' : 'estaciones';
  const falta = en && v ? faltan(en.metros, v.destino, sentido(v.linea, v.sentido).estaciones) : 0;
  const mio = en && v && lista.filter((c) => c.sentido === v.sentido).map((c) => ({ c, m: enLinea(c, v.linea) })).filter((x): x is { c: Camion; m: number } => x.m !== null).sort((x, y) => Math.abs(x.m - en.metros) - Math.abs(y.m - en.metros))[0]?.c;
  const pregunta = PREGUNTAS.find((p) => !resp.includes(p.tipo)), hayReportes = !!mio && PREGUNTAS.some((p) => mio.reportes[p.tipo]);
  const donde = (c: Camion) => porDonde(c.metros, sentido(c.linea, c.sentido).estaciones);
  const dura = tarda(tramos ?? [], medidos), faltaCamion = vienen[0] && t ? faltan(vienen[0].c.metros, vienen[0].meta, sentido(vienen[0].c.linea, vienen[0].c.sentido).estaciones) : 0;
  const cerrado = !!t && !ali && !vienen[0] && !hayServicio(t.linea, ahora);
  const grande = en && v ? (ali ? rango : minutos)(llegada({ metros: en.metros, hace: 0, velocidad: mio?.velocidad ?? null }, v.destino, medidosDe(medidos, v.linea, v.sentido), velBase(v.linea)) ?? 0) : !t ? (pegadas ? 'A pie' : 'Sin ruta') : vienen[0] ? (ali ? rango : minutos)(vienen[0].seg) : cerrado ? `${HORARIO[t.linea][0]}:00` : dura;
  const rotulo = v || !t || vienen[0] ? '' : cerrado ? `La Línea ${numero(t.linea)} empieza a las` : 'Tu viaje, sin contar la espera';
  const detalle = v ? `para ${v.parada}`
    : !t ? (pegadas ? 'Esas dos paradas están a unos pasos.' : `No encontramos cómo llegar a ${a.nombre}. Prueba con una esquina cercana.`)
    : vienen[0] ? `${ali ? `${nombre(vienen[0].c.linea)}. ` : ''}${donde(vienen[0].c)}` : '';
  const cuantas = (n: number) => `${n} ${n === 1 ? son : varias}`, lapso = (s: number) => (s < 90 ? '1 min' : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`);
  // Hace cuánto pasó el último, solo cuando no viene ninguno.
  const solo = !v && !vienen[0] && viejo <= 90 && t ? opciones(t).map(({ s, sube }) => `${s.linea}|${s.sentido}|${sube.metros}`).join() : '';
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
  const recorta = ali ? undefined : en && v ? recorte(v.linea, v.sentido, v.parada, undefined, en.metros) : t ? recorte(vienen[0]?.c.linea ?? t.linea, t.sentido, t.baja.nombre, t.sube.nombre, vienen[0]?.c.metros) : undefined;
  const corto = mapa === 'linea' ? undefined : recorta, enTotal = viejo > 90 ? 0 : lista.filter((x) => numero(x.linea) === linea).length;
  const lejosT = <Text style={s.suave}>A tu camión le faltan {faltaCamion} estaciones para {t?.sube.nombre}.</Text>;
  const parado = v ? null : t ?? null, cual = parado && `${parado.linea}|${parado.sentido}|${parado.sube.nombre}`;
  useEffect(() => { dondeSube(parado); }, [cual]);
  // Tras un transbordo, propone seguir desde donde te dejó el camión.
  const dejo = viaje?.fin !== 'llegaste' ? undefined : !esAlimentadora(viaje.viaje.linea) ? parada(`${numero(viaje.viaje.linea)}|${viaje.viaje.parada}`) : (() => {
    const e = sentido(viaje.viaje.linea, viaje.viaje.sentido).estaciones.find((x) => x.metros === viaje.viaje.destino);
    return e && dondeQuedaste([e.lat, e.lon]);
  })(), conectan = v ? [] : enEstacion(a.id), vivo = { lista, viejo, medidos };
  const sigue = useMemo(() => (dejo && dejo.id !== a.id && distancia([dejo.lat, dejo.lon], [a.lat, a.lon]) > 300 && (planear(dejo, a) || combinar([dejo.lat, dejo.lon], a, 300)) ? dejo : undefined), [dejo?.id, a]);

  const campo = (k: 'de' | 'a') => { const p = k === 'de' ? de : a; return { icono: k === 'de' ? 'aqui' as const : 'destino' as const, t: p.nombre, linea: p.linea >= ALIM ? ALIM : p.linea, onPress: () => setElige(k),
    a11y: `${k === 'a' ? 'Voy a' : cerca ? 'Cerca de ti,' : 'Estoy en'} ${p.nombre}, ${p.linea >= ALIM ? 'parada de alimentadora' : `Línea ${p.linea}`}. Toca para cambiar` }; };
  const dosFormas = !v && !!mezcla && !!porLinea, buses = viejo > 90 ? [] : lista, seg = (x: number) => (ali ? rango : minutos)(x);

  return (
    <View style={{ flex: 1 }}><ScrollView ref={rollo} contentContainerStyle={{ paddingBottom: 70 }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[linea], paddingTop: arriba + 14 }]}>
        {v ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={[s.marca, { flex: 1 }]}>{nombre(v.linea)} hacia {sentido(v.linea, v.sentido).hacia}</Text></View> : <>
          <Campos filas={[campo('de'), campo('a')]} voltear={() => ruta(a, de)} volteaA11y="Invertir origen y destino" />
          <View style={[s.fila, { marginTop: 10 }]}>
            {LUGARES.map(([k, n]) => <Pill key={k} cabeza linea={linea} icono={k} si={!!lugares[k] && lugares[k] === a.id} t={dosFormas ? undefined : n} a11y={lugares[k] ? `Ir a ${n}` : `Agregar ${n}`} onPress={() => irA(k)} onLongPress={() => setElige(k)} />)}
            {dosFormas && <View style={{ flexDirection: 'row', gap: 6, marginLeft: 'auto' }}>{([[false, 'Con alimentadora', mezcla!], [true, 'Solo líneas', porLinea!]] as const).map(([k, n, r]) => (
              <Pill key={n} cabeza linea={linea} si={k !== mixto} a11y={`${n}, ${tarda([...r], medidos)}`} t={tarda([...r], medidos)} onPress={() => prefiere(k)}>{[...new Set(r.map((x) => (esAlimentadora(x.linea) ? x.linea : numero(x.linea))))].map((x) => <Chip key={x} linea={x} lado={20} aro={k === mixto} />)}</Pill>))}</View>}
          </View></>}
        <View style={{ marginTop: 14 }}>
          {!!rotulo && <Text style={s.rotulo}>{rotulo}</Text>}
          <Text style={s.num} accessibilityLiveRegion="polite">{grande}</Text>
          {!!detalle && <Text style={s.det}>{detalle}</Text>}
          <View style={[s.fila, { marginTop: 8 }]}>
            {v ? <Dato cabeza icono="destino" t={falta === 1 ? `Falta 1 ${son}` : `Faltan ${cuantas(falta)}`} />
              : vienen[0] ? <><Dato cabeza icono="destino" t={faltaCamion ? `A ${cuantas(faltaCamion)}` : 'Ya casi llega'} /><Dato cabeza icono="gente" t={vienen[0].c.personas === 1 ? '1 comparte' : `${vienen[0].c.personas} comparten`} />{!dosFormas && <Dato cabeza icono="viaje" t={`Viaje: ${dura}`} />}<Etiquetas cabeza c={vienen[0].c} /></>
              : cerrado ? <><Dato cabeza icono="reloj" t={`De ${HORARIO[t!.linea][0]}:00 a ${HORARIO[t!.linea][1]}:00`} /><Dato cabeza icono="viaje" t={`Viaje: ${dura}`} /></>
              : t && <><Dato cabeza icono="senal" t={viejo > 90 ? 'Sin conexión para ver camiones' : 'Nadie comparte ahora'} />{viejo <= 90 && paso !== null && <Dato cabeza icono="reloj" t={`Pasó uno hace ${lapso(paso)}`} />}</>}
          </View>
        </View>
        {(v || t) && <Escena linea={linea} faltan={lejos} lleno={lleno} fin={v?.parada ?? t!.sube.nombre} />}
      </View>
      <View style={s.cuerpo}>
        {!!error && <Text style={s.aviso}>{error}</Text>}
        {aviso && !v && <Nota icono="campana" titulo={aviso.titulo} detalle={aviso.texto} cerrar={cerrarAviso} cierra="Entendido" />}
        {nueva && !v && <Nota icono="bajar" titulo={`Ya salió la versión ${nueva}`} detalle="Se instala encima, no pierdes nada." cerrar={despues} cierra="Luego"><Pill si linea={1} t="Descargar" onPress={() => { version.descargar().catch(() => setError('No se pudo abrir la página de descarga.')); }} /></Nota>}
        {en && v ? <>
          {falta <= 2 && <Text style={s.aviso}>Prepárate, ya casi es tu parada.</Text>}
          <Text style={s.h2}>{en.enviado && ahora - en.enviado < 60000 ? 'Estás compartiendo este camión' : 'Buscando señal para compartir'}</Text>
          {en.enviado && <Text style={s.suave}>Última posición enviada hace {Math.max(1, Math.round((ahora - en.enviado) / 1000)) < 90 ? `${Math.max(1, Math.round((ahora - en.enviado) / 1000))} s` : `${Math.round((ahora - en.enviado) / 60000)} min`}.</Text>}
          <Text style={s.suave}>Los demás ven el camión, nunca a ti. {v.avisa ? 'Puedes apagar la pantalla o cerrar la app: te avisamos antes de tu parada.' : 'Puedes apagar la pantalla, pero sin permiso de notificaciones no te podemos avisar antes de tu parada.'}</Text>
          <View style={s.corte}>{pregunta ? <><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Text style={s.h2}>{pregunta.texto}</Text><Text style={s.suave}>Opcional. Le sirve a los que esperan.</Text></View><Toca icono="cerrar" t="Saltar esta pregunta" off={ocupado} onPress={() => setResp([...resp, pregunta.tipo])} /></View>
            <View style={{ flexDirection: 'row', gap: 8 }}>{pregunta.op.map((o, i) => <Loseta key={o} t={o} icono={pregunta.iconos[i]} off={ocupado || !en.enviado} onPress={() => hacer(async () => { await servidor.reportar(v.id, pregunta.tipo, i); setResp([...resp, pregunta.tipo]); })} />)}</View></>
            : <><Text style={s.h2}>Listo, gracias</Text><Text style={s.txt}>{hayReportes ? 'Esto ven los que esperan más adelante:' : 'Tu camión se sigue compartiendo, aunque no contestes.'}</Text>{mio && <Etiquetas c={mio} />}<Boton centro icono="editar" t={hayReportes ? 'Actualizar mis respuestas' : 'Contestar las preguntas'} onPress={() => setResp([])} /></>}</View>
          <Boton centro style={{ marginTop: 10 }} t="Ya me bajé" off={ocupado} onPress={() => hacer(async () => { await terminar(en, 'bajaste'); await refrescar(); })} />
        </> : <>
          {viaje?.fin && <View style={{ gap: 10, marginBottom: 16 }}><Text style={s.h2}>{FIN[viaje.fin]}, y ya no compartes nada</Text>
            <Boton centro linea={sigue && linea} t={sigue ? `Seguir a ${a.nombre}` : 'Entendido'} onPress={() => hacer(async () => { if (sigue) ruta(sigue, a); await olvidar(); await refrescar(); })} /></View>}
          {dudas.length ? <><Text style={s.h2}>¿En cuál vas?</Text>
            {dudas.map((c) => <Boton key={c.s.linea} t={`${nombre(c.s.linea)}, hacia ${c.s.hacia}`} icono="camion" off={ocupado} onPress={() => hacer(() => arrancar(c))} />)}
            <Boton t="En ninguna" onPress={() => setDudas([])} /></>
            : t && <Boton linea={linea} t={ocupado ? 'Buscando tu ubicación…' : 'Ya me subí'} off={ocupado} onPress={meSubi} />}
          {t && <Reportes todos={ali} lista={viejo > 90 ? [] : deTuViaje(reportes, tramos!)} />}
          <Pasos {...{ tramos: tramos ?? [], desde, a }} />
          {vienen.length > 1 && <Text style={[s.h2, { marginTop: 8 }]}>Después</Text>}
          {vienen.slice(1, 5).map(({ c, seg: x }) => <Paso key={c.id} linea={c.linea} t={donde(c)} sub={c.personas > 1 ? `${c.personas} comparten` : undefined} der={seg(x)}><Etiquetas c={c} /></Paso>)}
        </>}
        {!v && mias.length > 0 && <View style={{ marginTop: 18 }}><Text style={[s.h2, { marginBottom: 8 }]}>Tus alimentadoras</Text>
          {mias.map((x) => { const y = tituloDe(x); return <Fila key={`${x.id}|${x.sentido}|${x.sube}|${x.baja}`} {...y} {...{ x, vivo, abrir }} />; })}</View>}
        {conectan.length > 0 && <View style={{ marginTop: 18 }}><Boton centro icono="camion" t={alim ? 'Ocultar alimentadoras' : `${conectan.length === 1 ? 'Hay 1 alimentadora' : `Hay ${conectan.length} alimentadoras`} en ${a.nombre}`} onPress={() => setAlim(!alim)} />
          {alim && <View style={{ marginTop: 10 }}>{conectan.map((r) => <Fila key={r.id} r={r} x={abreEn(r, [a.lat, a.lon])} {...{ vivo, abrir }} />)}</View>}</View>}
        {v && ali ? <><Text style={[s.h2, { marginTop: 14 }]}>Lo que te falta</Text>
          <ParadasRuta s={sentido(v.linea, v.sentido)} {...(() => { const e = sentido(v.linea, v.sentido).estaciones, baja = e.findIndex((x) => x.metros === v.destino), a = baja < 0 ? e.length - 1 : baja; return { de: Math.min(a, Math.floor(indice(en!.metros, e))), a, marcas: [a] }; })()} lista={buses} mio={mio?.id} /></> : (v || t) && <>
        <Text style={[s.h2, { marginTop: 14 }]}>{mapa === 'linea' && !ali ? `Línea ${linea} en este momento` : `Tu tramo de la ${nombre(v?.linea ?? t!.linea)}`}</Text>
        {!v && mapa === 'no' && <Tira s={sentido(t!.linea, t!.sentido)} t={t!} lista={buses} mio={vienen[0]?.c.id} />}
        {ali && t ? mapa !== 'no' && <ParadasRuta s={sentido(t.linea, t.sentido)} {...(() => { const e = sentido(t.linea, t.sentido).estaciones, de = e.indexOf(t.sube), a = e.indexOf(t.baja); return { de, a, marcas: [de, a] }; })()} lista={buses} /> : (v || mapa !== 'no') && <>
          {corto?.lejos && !t?.sentido && lejosT}
          <MapaLinea linea={linea} solo={corto} lista={buses} marcas={v ? [v.parada] : [t?.sube.nombre, t?.baja.nombre].filter((x) => x !== undefined)} mio={(en ? mio || undefined : vienen[0]?.c)?.id} />
          {corto?.lejos && !!t?.sentido && lejosT}</>}
        <View style={[s.fila, { marginTop: 4 }]}>
          {!v && <Pill icono="lista" linea={linea} t={mapa === 'no' ? `Ver ${varias}` : 'Ocultar'} onPress={() => setMapa(mapa === 'no' ? 'tramo' : 'no')} />}
          {!ali && recorta && (v || mapa !== 'no') && <Pill icono={mapa === 'linea' ? 'viaje' : 'mapa'} linea={linea} t={mapa === 'linea' ? 'Solo tu tramo' : `Línea completa${enTotal ? `, ${enTotal === 1 ? '1 camión' : `${enTotal} camiones`}` : ''}`} onPress={() => setMapa(mapa === 'linea' ? 'tramo' : 'linea')} />}
        </View></>}
        <Text style={[s.suave, { marginTop: 12 }]}>App no oficial, en pruebas. Los tiempos son estimados.</Text>
      </View>
      {elige && <Elegir titulo={TITULO[elige]} gps={elige !== 'a'} lugares={elige === 'casa' || elige === 'trabajo' ? undefined : LUGARES.map(([k, n]) => ({ icono: k, t: n, parada: lugares[k] ? lugar(lugares[k]!) ?? undefined : undefined, cambiar: () => setElige(k) }))} cerrar={() => setElige(null)} listo={elegida} />}
    </ScrollView><Franja linea={linea} /></View>
  );
}

/** Cómo llegar, paso por paso: lo que caminas y lo que tomas. */
function Pasos({ tramos, desde, a }: { tramos: Tramo[]; desde: Pick<Parada, 'nombre' | 'lat' | 'lon'>; a: Parada }) {
  const { s } = useTema(), m = (x: number) => `${redondo(x)} m`, fin = tramos.at(-1), sale = tramos[0] ? aPie(desde, tramos[0].sube) : 0, llega = fin ? aPie(a, fin.baja) : 0;
  return (
    <View>
      {tramos.map((x, i) => {
        const antes = tramos[i - 1], andas = antes ? caminata(antes, x) : sale, ali = esAlimentadora(x.linea), n = faltan(x.sube.metros, x.baja.metros, sentido(x.linea, x.sentido).estaciones);
        const otras = ali ? [...new Set(opciones(x).slice(1).map((y) => y.s.linea))] : [];
        const que = !antes ? (andas >= 20 ? `Baja en ${x.baja.nombre}` : `Sube en ${x.sube.nombre}`) : numero(antes.linea) === numero(x.linea) ? (antes.linea === x.linea ? 'Cambia de sentido' : `Cambia al que va a ${sentido(x.linea, x.sentido).hacia}`) : andas < 20 ? `Ahí mismo, cambia a la ${nombre(x.linea)}` : `Cambia a la ${nombre(x.linea)}`;
        return (
          <View key={i}>
            {andas >= 20 && <Paso icono="apie" t={`Camina a ${x.sube.nombre}`} der={m(andas)} />}
            <Paso linea={x.linea} t={que} sub={`Hacia ${ali ? sentido(x.linea, x.sentido).hacia : rumbo(x)}.${!antes && andas >= 20 ? '' : ` Baja en ${x.baja.nombre}.`}`} der={`${n} ${ali ? (n === 1 ? 'parada' : 'paradas') : n === 1 ? 'estación' : 'estaciones'}`}>
              {otras.length > 0 && <View style={s.fila}><Text style={s.suave}>{otras.length > 1 ? 'También te sirven' : 'También te sirve'}</Text>{otras.map((y) => <Chip key={y} linea={y} lado={20} />)}</View>}</Paso>
          </View>);
      })}
      {llega >= 20 && <Paso icono="apie" t={`Camina a ${a.nombre}`} der={m(llega)} />}
      {tramos.length > 0 && (tramos.length > 1 || sale >= 20 || llega >= 20) && <Text style={s.suave}>Si hay que cruzar, usa el puente peatonal o el semáforo.</Text>}
    </View>
  );
}

function Principal() {
  const { s, c } = useTema(), [medidos, setMedidos] = useState<Medidos>({}), medido = useRef(0);
  const [nueva, setNueva] = useState<string | null>(null), buscado = useRef(0);
  const [sube, dondeSube] = useState<Tramo | null>(null), [reportes, setReportes] = useState<Reporte[]>([]), visto = useRef(0);
  const verReportes = useCallback(async () => { visto.current = Date.now(); try { setReportes(await servidor.reportesParada()); } catch { visto.current = 0; } }, []);
  const [listo, setListo] = useState<boolean | null>(null), [tab, setTab] = useState<Tab>('viaje');
  const [vista, ver] = useState<Vista>({ linea: 1 }), [abierta, setAbierta] = useState<(Abierta & { desde: Tab }) | null>(null), [mias, setMias] = useState<Abierta[]>([]);
  useEffect(() => { AsyncStorage.getItem('alimentadoras').then((x) => { if (x) setMias(deGuardadas(JSON.parse(x))); }).catch(() => {}); }, []);
  const [pide, setPide] = useState<Pide | null>(null), ir = (k: Pide['k'], p: Parada) => { setPide({ k, p }); setTab('viaje'); };
  const [aviso, setAviso] = useState<servidor.Aviso | null>(null);
  useEffect(() => { novedades.encender().catch(() => {}); }, []);
  const abrir = useCallback((x: Abierta) => { setAbierta((y) => ({ ...x, desde: y?.desde ?? tab })); setTab('lineas'); }, [tab]), cerrar = useCallback(() => { if (abierta) setTab(abierta.desde); setAbierta(null); }, [abierta]);
  const guardar = () => { if (!abierta) return; const { desde, ...x } = abierta, l = mias.some((y) => misma(y, x)) ? mias.filter((y) => !misma(y, x)) : [...mias, x]; setMias(l); AsyncStorage.setItem('alimentadoras', JSON.stringify(paraGuardar(l))); };
  const [lista, setLista] = useState<Camion[]>([]), [bajado, setBajado] = useState(0), [ahora, setAhora] = useState(Date.now()), [viaje, setViaje] = useState<Estado | null>(null);
  useEffect(() => { servidor.conexion().then((c) => setListo(!!c)); revivir().catch(() => {}); }, []);
  const refrescar = useCallback(async () => {
    if (Date.now() - medido.current > 30 * 60000) { medido.current = Date.now(); servidor.tiempos().then(setMedidos).catch(() => { medido.current = 0; }); }
    if (Date.now() - buscado.current > 6 * 3600000) { buscado.current = Date.now(); version.buscar().then((v) => { setNueva(v); if (v) novedades.visto('version', v); }).catch(() => {}); novedades.pendiente().then(setAviso).catch(() => {}); servidor.ciclo().then(guardarCiclo).catch(() => {}); }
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
        <View style={{ flex: 1, display: tab === 'viaje' ? 'flex' : 'none' }}><Viaje {...{ lista, bajado, ahora, viaje, refrescar, medidos, nueva, reportes, dondeSube, mias, abrir, aviso, pide }} cerrarAviso={() => { if (aviso) novedades.cerrar(aviso); setAviso(null); }} despues={() => { if (nueva) version.luego(nueva); setNueva(null); }} /></View>
        {tab === 'mapa' && <Mapa vivo={vivo} reportes={conectado ? reportes : []} ir={enViaje ? undefined : ir} alimentadoras={(estacion) => { setAbierta(null); ver({ linea: ALIM, estacion }); setTab('lineas'); }} />}
        {tab === 'lineas' && <View style={{ flex: 1 }}>{abierta ? <RutaAbierta key={abierta.id} x={abierta} {...{ vivo, abrir, cerrar, guardar }} ocupada={enViaje} reportes={conectado ? reportes : []} guardada={mias.some((y) => misma(y, abierta))} arranco={async () => { await refrescar(); setAbierta(null); setTab('viaje'); }} />
          : <Lineas {...{ vista, ver, abrir, vivo, conectado }} reportes={conectado ? reportes : []} />}</View>}
        {tab !== 'mapa' && <Flotante tramo={abierta && tab === 'lineas' ? tramoDe(abierta) : sube} viajando={enViaje} reportes={conectado ? reportes : []} refrescar={verReportes} />}
      </View>
      <SafeAreaView edges={['bottom']} style={s.tabs}>
        {([['viaje', 'Viaje', 'viaje'], ['mapa', 'Mapa', 'mapa'], ['lineas', 'Líneas', 'camion']] as const).map(([k, n, icono]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => { if (k === 'lineas' && tab === k) setAbierta(null); setTab(k); }} style={s.tab}><Icono n={icono} lado={23} color={tab === k ? c.linea(1) : c.suave} /><Text style={[s.tabT, tab === k && { color: c.linea(1), fontWeight: '800' }]}>{n}</Text></Pressable>))}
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
