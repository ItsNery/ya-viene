import { useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, Modal, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, G, Path, Polyline, Rect, Text as Letra } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { abordar, alimentadora, buscar, cercaDe, masCerca, nombreRuta, propone, rango, tambien, type Hallazgo, type Ruta } from './alimentadoras';
import { Corrige } from './Corrige';
import { Escena } from './Escena';
import { distancia, faltan, indice, llegada, porDonde, puntoEn, segundosEntre, type Camion, type Punto, type Sentido } from './linea';
import { medidosDe, parada, velBase, type Medidos, type Tramo } from './red';
import { Reportes } from './Reportes';
import * as servidor from './servidor';
import { deTuViaje, type Reporte } from './tiposReporte';
import { ALIM, AMARILLO, Boton, Chip, COLOR, Etiquetas, Franja, gente, Text, TextInput, texto, TINTA, useTema } from './ui';
import { subir, ubicar, ubicarCallado } from './viaje';

/** Una ruta con dónde subes y dónde bajas, por su lugar en la lista de paradas. */
export type Abierta = { id: number; sentido: 0 | 1; sube: number; baja: number };
export type EnVivo = { lista: Camion[]; viejo: number; medidos: Medidos };
const sentidoDe = (x: Abierta) => alimentadora(x.id)!.sentidos[x.sentido];
/** Como un tramo del planeador, para los reportes. */
export const tramoDe = (x: Abierta): Tramo => ({ linea: x.id, sentido: x.sentido, sube: sentidoDe(x).estaciones[x.sube], baja: sentidoDe(x).estaciones[x.baja] });
export const abre = (r: Ruta, sentido: 0 | 1, sube: number): Abierta => ({ id: r.id, sentido, sube, baja: r.sentidos[sentido].estaciones.length - 1 });
export const abreEn = (r: Ruta, p: Punto | null) => { const x = propone(r, p); return abre(r, x.sentido, x.sube); };
export const misma = (a: Abierta, b: Abierta) => a.id === b.id && a.sentido === b.sentido && a.sube === b.sube && a.baja === b.baja;

/** Los camiones que todavía no pasan por esa parada, el primero en llegar primero. */
function vienen(s: Sentido, sube: number, { lista, viejo, medidos }: EnVivo) {
  const meta = s.estaciones[sube].metros;
  return (viejo > 90 ? [] : lista.filter((c) => c.linea === s.linea && c.sentido === s.sentido))
    .map((c) => ({ c, seg: llegada({ ...c, hace: c.hace + viejo }, meta, medidosDe(medidos, s.linea, s.sentido), velBase(s.linea)) }))
    .filter((x): x is { c: Camion; seg: number } => x.seg !== null).sort((x, y) => x.seg - y.seg);
}
const metrosA = (d: number) => `a ${Math.max(1, Math.round(d / 50)) * 50} m`;

/** Un renglón que abre una ruta. `x` trae la parada; sin ella sale la ruta en general. */
export function Fila({ r, titulo, detalle, x, vivo, abrir }: { r: Ruta; titulo?: string; detalle?: string; x: Abierta; vivo?: EnVivo; abrir: (x: Abierta) => void }) {
  const { s, c } = useTema(), v = vivo && vienen(sentidoDe(x), x.sube, vivo)[0];
  return (
    <Pressable accessibilityRole="button" onPress={() => abrir(x)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, borderTopWidth: 1, borderColor: c.raya }, pressed && { opacity: 0.6 }]}>
      <View style={{ minWidth: 60 }}><Chip linea={r.id} /></View>
      <View style={{ flex: 1 }}><Text style={[s.txt, { fontWeight: '600' }]}>{titulo ?? r.entre.join(' – ')}</Text>{!!detalle && <Text style={s.suave}>{detalle}</Text>}</View>
      {!!v && <Text style={[s.txt, { fontWeight: '800' }]}>{rango(v.seg)}</Text>}
    </Pressable>
  );
}

/** Todas las rutas: primero las que pasan a pie de ti, y un buscador que entiende colonias, calles y estaciones. */
export function Catalogo({ q, setQ, vivo, abrir }: { q: string; setQ: (q: string) => void; vivo: EnVivo; abrir: (x: Abierta) => void }) {
  const { s, c } = useTema(), [yo, setYo] = useState<Punto | null>(null);
  useEffect(() => { let va = true; ubicarCallado().then((p) => { if (va) setYo(p); }); return () => { va = false; }; }, []);
  const cerca = useMemo(() => (yo ? cercaDe(yo) : []), [yo]), hay = useMemo(() => buscar(q), [q]);
  // Las que ya traen camión en camino, primero.
  const orden = cerca.map((x) => ({ ...x, seg: vienen(x.s, x.i, vivo)[0]?.seg ?? Infinity })).sort((a, b) => (a.seg === b.seg ? a.d - b.d : a.seg - b.seg)).slice(0, 6);
  const deHallazgo = ({ r, sentido, sube }: Hallazgo) => (sentido === undefined || sube === undefined ? abreEn(r, yo) : abre(r, sentido, sube));
  return (
    <View>
      <TextInput style={s.campo} value={q} onChangeText={setQ} placeholder="Tu colonia, calle, estación o número" placeholderTextColor={c.suave} autoCorrect={false} accessibilityLabel="Busca tu alimentadora por colonia, calle, estación o número" />
      {!q.trim() && orden.length > 0 && <View style={{ marginTop: 18 }}><Text style={[s.h2, { marginBottom: 8 }]}>Pasan cerca de ti</Text>
        {orden.map((x) => { const r = alimentadora(x.s.linea)!; return <Fila key={`${x.s.linea}|${x.s.sentido}`} r={r} titulo={`Hacia ${x.s.hacia}`} detalle={`${x.s.estaciones[x.i].nombre}, ${metrosA(x.d)}`} x={abre(r, x.s.sentido, x.i)} {...{ vivo, abrir }} />; })}</View>}
      <View style={{ marginTop: 18 }}>
        {!q.trim() && <Text style={[s.h2, { marginBottom: 8 }]}>Todas</Text>}
        {hay.map((h) => <Fila key={h.r.id} r={h.r} detalle={h.pasa && `Pasa por ${h.pasa}`} x={deHallazgo(h)} abrir={abrir} />)}
        {!hay.length && <Text style={s.txt}>Ninguna coincide. Prueba con la colonia, una calle o el número de la ruta.</Text>}
      </View>
      <Text style={[s.suave, { marginTop: 22 }]}>Los recorridos son los que publica RUTA. Muchas paradas no tienen nombre oficial: les pusimos el de la esquina, con mapas de Overture Maps y © colaboradores de OpenStreetMap.</Text>
    </View>
  );
}

/** Las paradas del recorrido, de una en una, con los camiones donde van. */
export function ParadasRuta({ s: r, de = 0, a = r.estaciones.length - 1, marcas = [], lista, mio }: { s: Sentido; de?: number; a?: number; marcas?: number[]; lista: Camion[]; mio?: string }) {
  const { c } = useTema(), ALTO = 40, EJE = 48, est = r.estaciones.slice(de, a + 1);
  const van = lista.filter((x) => x.linea === r.linea && x.sentido === r.sentido).map((v) => ({ v, y: indice(v.metros, r.estaciones) - de })).filter((x) => x.y >= 0 && x.y <= est.length - 1);
  return (
    <View style={{ marginTop: 10, height: est.length * ALTO }}>
      <View style={{ position: 'absolute', left: EJE - 2, top: ALTO / 2, height: (est.length - 1) * ALTO, width: 4, backgroundColor: c.linea(r.linea) }} />
      {est.map((e, i) => { const yo = marcas.includes(i + de), d = yo ? 18 : 12; return (
        <View key={i} style={{ height: ALTO, justifyContent: 'center', paddingLeft: 72 }}>
          <View style={{ position: 'absolute', left: EJE - d / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: c.linea(r.linea), backgroundColor: yo ? AMARILLO : c.fondo }} />
          <Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 18, color: c.tinta, fontWeight: yo ? '800' : '400' }}>{e.nombre}</Text></View>); })}
      {van.map(({ v, y }) => (
        <View key={v.id} accessibilityLabel={`Camión hacia ${r.hacia}, ${porDonde(v.metros, r.estaciones)}, ${gente(v.personas)}`}
          style={{ position: 'absolute', left: 4, top: ALTO * (y + 0.5) - 11, width: 32, height: 22, borderRadius: 6, backgroundColor: v.id === mio ? AMARILLO : COLOR[r.linea], borderWidth: 1.5, borderColor: v.id === mio ? TINTA : '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 18, height: 7, borderRadius: 2, backgroundColor: v.id === mio ? TINTA : '#fff' }} /></View>))}
    </View>
  );
}

/** El recorrido a escala, con el norte arriba. No trae calles: es para ver por dónde da la vuelta. */
function Mapa({ r, x, lista }: { r: Ruta; x: Abierta; lista: Camion[] }) {
  const { c, oscuro } = useTema(), W = 400, H = 320, s = r.sentidos[x.sentido], C = Math.cos((19.05 * Math.PI) / 180);
  const f = useMemo(() => {
    const t = r.sentidos.flatMap((o) => o.traza), X = t.map((p) => p[1] * C), Y = t.map((p) => -p[0]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0;
    const k = Math.min((W - 60) / (w || 1e-4), (H - 60) / (h || 1e-4));
    return (p: Punto): [number, number] => [(p[1] * C - x0) * k + (W - w * k) / 2, (-p[0] - y0) * k + (H - h * k) / 2];
  }, [r]);
  const linea = (o: Sentido) => o.traza.map((p) => f(p).map((n) => n.toFixed(1)).join()).join(' ');
  const marca = (i: number, t: string) => { const [a, b] = f(puntoEn(s, s.estaciones[i].metros)), der = a > W * 0.55; return (
    <G key={t}><Circle cx={a} cy={b} r={8} fill={AMARILLO} stroke={c.linea(r.id)} strokeWidth={3} />
      <Letra x={a + (der ? -14 : 14)} y={b + 5} textAnchor={der ? 'end' : 'start'} fontSize={15} fontWeight="800" fontFamily="Figtree" fill={c.tinta}>{t}</Letra></G>); };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Mapa del recorrido de ${nombreRuta(r)}`} style={{ width: '100%', aspectRatio: W / H, backgroundColor: oscuro ? '#17204a' : '#eef1fc', borderRadius: 8, marginTop: 4 }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        {r.sentidos.filter((o) => o !== s).map((o) => <Polyline key={o.sentido} points={linea(o)} fill="none" stroke={oscuro ? '#46539a' : '#b3bde4'} strokeWidth={4} strokeLinejoin="round" />)}
        <Polyline points={linea(s)} fill="none" stroke={c.linea(r.id)} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
        {marca(x.sube, 'Subes')}{marca(x.baja, 'Bajas')}
        {lista.filter((v) => v.linea === s.linea && v.sentido === s.sentido).map((v) => { const [a, b] = f(puntoEn(s, v.metros)); return <G key={v.id}><Rect x={a - 14} y={b - 9} width={28} height={18} rx={5} fill={COLOR[r.id]} stroke="#fff" strokeWidth={2} /><Rect x={a - 8} y={b - 4} width={16} height={6} rx={1} fill="#fff" /></G>; })}
      </Svg>
    </View>
  );
}

function Lista({ titulo, est, desde, listo, cerrar }: { titulo: string; est: Sentido['estaciones']; desde: number; listo: (i: number) => void; cerrar: () => void }) {
  const { s, c } = useTema(), m = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" onRequestClose={cerrar}><View style={{ flex: 1, backgroundColor: c.fondo }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[ALIM], paddingTop: m.top + 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }]}>
        <Text style={[s.marca, { flex: 1 }]}>{titulo}</Text><Pressable accessibilityRole="button" onPress={cerrar} style={s.contorno}><Text style={s.contornoT}>Cerrar</Text></Pressable></View>
      <FlatList contentContainerStyle={{ paddingBottom: m.bottom }} data={est} keyExtractor={(_, i) => String(i)} initialNumToRender={20}
        renderItem={({ item, index }) => <Pressable accessibilityRole="button" onPress={() => listo(index + desde)} style={s.item}><Text style={s.txt}>{item.nombre}</Text></Pressable>} />
    </View></Modal>
  );
}

/** Una alimentadora: en cuánto llega a tu parada, y "Ya me subí". */
export function RutaAbierta({ x, reportes, vivo, ocupada, guardada, abrir, cerrar, guardar, arranco }: { x: Abierta; reportes: Reporte[]; vivo: EnVivo; ocupada: boolean; guardada: boolean; abrir: (x: Abierta) => void; cerrar: () => void; guardar: () => void; arranco: () => Promise<void> }) {
  const { s, c } = useTema(), arriba = useSafeAreaInsets().top, r = alimentadora(x.id)!, o = sentidoDe(x), sube = o.estaciones[x.sube], baja = o.estaciones[x.baja];
  const [elige, setElige] = useState<null | 'sube' | 'baja'>(null), [mapa, setMapa] = useState(false), [todas, setTodas] = useState(false), [error, setError] = useState(''), [va, setVa] = useState(false), [paso, setPaso] = useState<number | null>(null);
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { cerrar(); return true; }); return () => h.remove(); }, [cerrar]);
  useEffect(() => { setError(''); }, [x]);
  const vs = vienen(o, x.sube, vivo), v = vs[0], n = v ? faltan(v.c.metros, sube.metros, o.estaciones) : 0;
  const dura = segundosEntre(sube.metros, baja.metros, velBase(r.id), medidosDe(vivo.medidos, r.id, x.sentido)), sin = !v && vivo.viejo <= 90;
  useEffect(() => {
    setPaso(null);
    if (!sin) return;
    let sigue = true;
    const ver = () => { servidor.ultimoPaso(r.id, x.sentido, sube.metros).then((p) => { if (sigue) setPaso(p); }).catch(() => {}); };
    ver(); const reloj = setInterval(ver, 60000);
    return () => { sigue = false; clearInterval(reloj); };
  }, [sin, r.id, x.sentido, sube.metros]);
  const otras = tambien(o, sube, baja).map((y) => ({ ...y, seg: vienen(y.s, y.i, vivo)[0]?.seg ?? Infinity })).sort((a, b) => (a.seg === b.seg ? a.s.linea - b.s.linea : a.seg - b.seg));
  const voltear = () => {
    const k = (1 - x.sentido) as 0 | 1, d = r.sentidos[k], i = masCerca(d, [baja.lat, baja.lon]).i;
    let j = d.estaciones.length - 1, lejos = Infinity;
    d.estaciones.forEach((e, z) => { const m = distancia([e.lat, e.lon], [sube.lat, sube.lon]); if (z > i && m < lejos) { j = z; lejos = m; } });
    abrir({ id: r.id, sentido: k, sube: i, baja: j });
  };
  const meSubi = async () => {
    setVa(true); setError('');
    try {
      const l = await ubicar();
      if ((l.precision ?? 0) > 100) throw new Error('El GPS todavía no te ubica bien. Acércate a una ventana e intenta otra vez.');
      const k = abordar(o, sube, baja, l);
      if (!k) throw new Error(`No estás en el recorrido de la ${nombreRuta(r)} hacia ${o.hacia}. Solo se comparte desde el camión.`);
      await subir(k); await arranco();
    } catch (e) { setError(texto(e)); setVa(false); }
  };
  const caja = (k: 'sube' | 'baja') => { const e = o.estaciones[x[k]]; return (
    <View style={{ flex: 1 }}><Text style={s.rotulo}>{k === 'sube' ? 'Subo en' : 'Bajo en'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${k === 'sube' ? 'Subo en' : 'Bajo en'} ${e.nombre}. Toca para cambiar`} style={s.sel} onPress={() => setElige(k)}><Text style={[s.selT, { fontSize: 15 }]} numberOfLines={2}>{e.nombre}</Text></Pressable></View>); };
  return (
    <View style={{ flex: 1 }}><ScrollView contentContainerStyle={{ paddingBottom: 70 }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[r.id], paddingTop: arriba + 14 }]}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Text style={[s.marca, { flex: 1 }]}>{nombreRuta(r)} hacia {o.hacia}</Text>
          <Pressable accessibilityRole="button" onPress={cerrar} style={s.contorno}><Text style={s.contornoT}>Volver</Text></Pressable></View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 12 }}>
          {caja('sube')}
          {r.sentidos.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel="Cambiar de sentido" onPress={voltear} style={[s.contorno, { width: 44, minHeight: 50, paddingHorizontal: 0 }]}>
            <Svg width={22} height={22} viewBox="0 0 22 22"><Path d="M3 7h15M14 3l4 4-4 4M19 15H4M8 11l-4 4 4 4" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></Pressable>}
          {caja('baja')}
        </View>
        <View style={{ marginTop: 16 }}>
          {!v && <Text style={s.rotulo}>Tu viaje dura unos</Text>}
          <Text style={s.num} accessibilityLiveRegion="polite">{rango(v ? v.seg : Math.max(60, dura))}</Text>
          <Text style={s.det}>{v ? `${porDonde(v.c.metros, o.estaciones)}, ${n > 1 ? `le faltan ${n} paradas` : n ? 'le falta 1 parada' : 'ya casi llega'}. ${gente(v.c.personas)}.`
            : `Más la espera. ${vivo.viejo > 90 ? 'No hay conexión para ver los camiones.' : `Ahora nadie comparte una que venga hacia ti.${paso === null ? '' : ` La última pasó hace ${paso < 90 ? '1 min' : paso < 5400 ? `${Math.round(paso / 60)} min` : `${Math.round(paso / 3600)} h`}.`}`}`}</Text>
        </View>
        <Escena linea={r.id} faltan={v ? Math.max(0, x.sube - indice(v.c.metros, o.estaciones)) : null} lleno={v?.c.reportes.lleno?.valor} fin={sube.nombre} />
      </View>
      <View style={s.cuerpo}>
        {!!error && <Text style={s.aviso} accessibilityLiveRegion="polite">{error}</Text>}
        {v && <Etiquetas c={v.c} />}
        {ocupada ? <Text style={s.txt}>Ya vas compartiendo un camión. Lo ves en la pestaña Viaje.</Text>
          : <Boton linea={r.id} t={va ? 'Buscando tu ubicación…' : v ? 'Ya me subí a este camión' : 'Ya me subí'} off={va} onPress={meSubi} />}
        <Boton centro t={guardada ? 'Quitar de Viaje' : 'Guardar en Viaje'} onPress={guardar} />
        {v && <Text style={s.suave}>Una vez arriba, tu viaje dura unos {rango(Math.max(60, dura))}. Va entre el tráfico, por eso damos un rango.</Text>}
        <Reportes todos lista={deTuViaje(reportes, [tramoDe(x)])} />
        {vs.length > 1 && <Text style={s.suave}>{vs.length === 2 ? 'Atrás viene otra, llega' : 'Atrás vienen más, la siguiente llega'} en {rango(vs[1].seg)}.</Text>}
        {otras.length > 0 && <View style={{ marginTop: 12 }}><Text style={s.h2}>{otras.length > 1 ? 'También te sirven' : 'También te sirve'}</Text>
          <Text style={[s.suave, { marginBottom: 8 }]}>Pasan por donde esperas y te dejan en {baja.nombre}.</Text>
          {otras.map((y) => { const q = alimentadora(y.s.linea)!, j = y.s.estaciones.reduce((m, e, z) => (z > y.i && distancia([e.lat, e.lon], [baja.lat, baja.lon]) < distancia([y.s.estaciones[m].lat, y.s.estaciones[m].lon], [baja.lat, baja.lon]) ? z : m), y.s.estaciones.length - 1);
            return <Fila key={q.id} r={q} titulo={`Hacia ${y.s.hacia}`} x={{ id: q.id, sentido: y.s.sentido, sube: y.i, baja: j }} {...{ vivo, abrir }} />; })}</View>}
        {r.conecta.length > 0 && <View style={{ marginTop: 12 }}><Text style={s.h2}>Conecta con</Text>
          {r.conecta.map((k) => parada(k)!).map((p) => <View key={p.id} style={s.tramo}><Chip linea={p.linea} lado={28} /><Text style={s.txt}>{p.nombre}</Text></View>)}</View>}
        <Boton centro style={{ marginTop: 12 }} t={mapa ? 'Ocultar mapa' : 'Ver mapa'} onPress={() => setMapa(!mapa)} />
        {mapa && <Mapa r={r} x={x} lista={vivo.viejo > 90 ? [] : vivo.lista} />}
        <Boton centro t={todas ? 'Ocultar paradas' : `Ver las ${o.estaciones.length} paradas`} onPress={() => setTodas(!todas)} />
        {todas && <ParadasRuta s={o} marcas={[x.sube, x.baja]} lista={vivo.viejo > 90 ? [] : vivo.lista} mio={v?.c.id} />}
        <Corrige r={r} s={o} sube={x.sube} />
        <Text style={[s.suave, { marginTop: 14 }]}>RUTA no publica el horario de las alimentadoras. Los tiempos son estimados.</Text>
      </View>
      {elige && <Lista titulo={elige === 'sube' ? '¿Dónde te subes?' : '¿Dónde te bajas?'} desde={elige === 'sube' ? 0 : x.sube + 1} est={elige === 'sube' ? o.estaciones.slice(0, -1) : o.estaciones.slice(x.sube + 1)} cerrar={() => setElige(null)}
        listo={(i) => { setElige(null); abrir(elige === 'baja' ? { ...x, baja: i } : { ...x, sube: i, baja: x.baja > i ? x.baja : o.estaciones.length - 1 }); }} />}
    </ScrollView><Franja linea={r.id} /></View>
  );
}
export const tituloDe = (x: Abierta) => ({ r: alimentadora(x.id)!, titulo: `Hacia ${sentidoDe(x).hacia}`, detalle: `En ${sentidoDe(x).estaciones[x.sube].nombre}` });

/** Las guardadas llevan el nombre de sus paradas: si un día cambia el recorrido, se buscan otra vez, y si ya no están se quitan. */
export const paraGuardar = (l: Abierta[]) => l.map((x) => ({ ...x, n: [sentidoDe(x).estaciones[x.sube].nombre, sentidoDe(x).estaciones[x.baja].nombre] }));
export function deGuardadas(l: ReturnType<typeof paraGuardar>): Abierta[] {
  return l.flatMap(({ n, ...x }) => {
    const e = alimentadora(x.id)?.sentidos[x.sentido]?.estaciones;
    if (!e) return [];
    if (e[x.sube]?.nombre === n[0] && e[x.baja]?.nombre === n[1]) return [x];
    const sube = e.findIndex((p) => p.nombre === n[0]), baja = e.findLastIndex((p) => p.nombre === n[1]);
    return sube >= 0 && baja > sube ? [{ ...x, sube, baja }] : [];
  });
}
