import { Camera, GeoJSONSource, Layer, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { BackHandler, Linking, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alimentadora, enEstacion, nombreRuta, RUTAS, type Ruta } from './alimentadoras';
import { dondeVa, tocado, type EnVivo } from './enMapa';
import { FichaCamion, FichaEstacion } from './Ficha';
import { Icono } from './Icono';
import { puntoEn, type Camion, type Punto } from './linea';
import { ANDENES, CAJA, centroPara, claves, enCaja, encuadre, ESTACIONES, estilo, LINEAS, recorridos, red, TODO, type Anden } from './mapaEstilo';
import { numero, parada, type Parada } from './red';
import type { Reporte } from './tiposReporte';
import { ALIM, AMARILLO, COLOR, Franja, Text, TINTA, Toca, useTema } from './ui';
import { seguir, ubicar } from './viaje';

// El mapa se quita al cambiar de pestaña, para no gastar batería. Aquí se acuerda de dónde lo dejaste.
type Vista = { center: [number, number]; zoom: number };
let quedo: Vista | null = null, conTodas = false;
const lonLat = ([lat, lon]: Punto): [number, number] => [lon, lat];

/** Las líneas van abajo de los nombres de las calles; las estaciones, arriba de todo. */
function Red({ foco }: { foco: number | null }) {
  const { c, oscuro } = useTema(), r = useMemo(() => red(c, oscuro, foco), [c, oscuro, foco]);
  return (
    <>
      <GeoJSONSource id="lineas" data={LINEAS}>
        <Layer id="linea-borde" type="line" beforeId="nombre-avenida" {...r.borde} />
        <Layer id="linea" type="line" beforeId="nombre-avenida" {...r.linea} />
      </GeoJSONSource>
      <GeoJSONSource id="estaciones" data={ESTACIONES}>
        <Layer id="estacion" type="circle" {...r.estacion} />
        <Layer id="estacion-nombre" type="symbol" minzoom={10} {...r.nombre} />
      </GeoJSONSource>
    </>
  );
}

/** Las calles con las líneas encima. Con `foco` las demás líneas se ponen grises. `fijo` no se mueve: es una vista previa. */
function Calles({ inicio, camara, fijo, etiqueta, listo, movio, toco, foco = null, children }: { foco?: number | null; toco?: (p: Punto) => void; inicio: Vista; camara?: Ref<CameraRef>; fijo?: boolean; etiqueta: string; listo?: () => void; movio?: (v: Vista, tu: boolean) => void; children?: ReactNode }) {
  const { c, oscuro } = useTema(), mapa = useMemo(() => estilo(c, oscuro), [c, oscuro]);
  return (
    <>
      <Map style={{ flex: 1 }} mapStyle={mapa} logo={false} attribution={false} compass={false} touchRotate={false} touchPitch={false} dragPan={!fijo} touchZoom={!fijo} doubleTapZoom={!fijo} doubleTapHoldZoom={!fijo} accessibilityLabel={etiqueta}
        onPress={toco && (({ nativeEvent: { lngLat } }) => toco([lngLat[1], lngLat[0]]))} onDidFinishLoadingMap={listo} onRegionDidChange={({ nativeEvent: e }) => movio?.({ center: e.center as [number, number], zoom: e.zoom }, e.userInteraction)}>
        <Camera ref={camara} initialViewState={inicio} minZoom={10} maxZoom={18} maxBounds={CAJA} />
        <Red foco={foco} />
        {children}
      </Map>
      <Pressable accessibilityRole="link" disabled={fijo} onPress={() => { Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => {}); }} hitSlop={10} style={{ position: 'absolute', left: 0, bottom: 0, backgroundColor: `${c.fondo}cc`, paddingHorizontal: 8, paddingVertical: 3, borderTopRightRadius: 6 }}>
        <Text style={{ fontSize: 12, color: c.suave }}>© OpenStreetMap, Overture Maps</Text></Pressable>
    </>
  );
}

const cosa = (p: Punto, properties: Record<string, string | number> = {}) => ({ type: 'Feature' as const, properties, geometry: { type: 'Point' as const, coordinates: lonLat(p) } });
type DeRuta = { r: Ruta; sentido: 0 | 1; sube: number; baja: number; lista: Camion[] };

/** El recorrido de una alimentadora sobre las calles: el sentido que ves, dónde subes, dónde bajas y sus camiones. */
function Recorrido({ r, sentido, sube, baja, lista }: DeRuta) {
  const { c } = useTema(), s = r.sentidos[sentido], color = c.linea(r.id);
  const fijas = useMemo(() => {
    const traza = (o: typeof s) => ({ type: 'Feature' as const, properties: { este: o === s ? 1 : 0 }, geometry: { type: 'LineString' as const, coordinates: o.traza.map(lonLat) } });
    return { lineas: { type: 'FeatureCollection' as const, features: r.sentidos.map(traza) },
      paradas: { type: 'FeatureCollection' as const, features: s.estaciones.map((e, i) => cosa([e.lat, e.lon], { n: i === sube ? 'Subes' : i === baja ? 'Bajas' : e.nombre, yo: i === sube || i === baja ? 1 : 0 })) } };
  }, [r, s, sube, baja]);
  const van = { type: 'FeatureCollection' as const, features: lista.filter((v) => v.linea === s.linea && v.sentido === s.sentido).map((v) => cosa(puntoEn(s, v.metros))) };
  const redondo = { 'line-cap': 'round' as const, 'line-join': 'round' as const }, letra = { 'text-field': ['get', 'n'] as any, 'text-font': ['FigtreeFuerte'], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'] as any, 'text-radial-offset': 1, 'text-justify': 'auto' as const, 'text-max-width': 9 };
  return (
    <>
      <GeoJSONSource id="ruta" data={fijas.lineas}>
        <Layer id="ruta-borde" type="line" beforeId="estacion" layout={redondo} paint={{ 'line-color': c.fondo, 'line-width': 9 }} />
        <Layer id="ruta-otra" type="line" beforeId="estacion" filter={['==', ['get', 'este'], 0]} layout={redondo} paint={{ 'line-color': color, 'line-width': 3, 'line-opacity': 0.45 }} />
        <Layer id="ruta-linea" type="line" beforeId="estacion" filter={['==', ['get', 'este'], 1]} layout={redondo} paint={{ 'line-color': color, 'line-width': 5.5 }} />
      </GeoJSONSource>
      <GeoJSONSource id="ruta-paradas" data={fijas.paradas}>
        <Layer id="ruta-parada" type="circle" beforeId="estacion-nombre" minzoom={13} filter={['==', ['get', 'yo'], 0]} paint={{ 'circle-radius': 4, 'circle-color': c.fondo, 'circle-stroke-color': color, 'circle-stroke-width': 2 }} />
        <Layer id="ruta-parada-nombre" type="symbol" minzoom={15} filter={['==', ['get', 'yo'], 0]} layout={{ ...letra, 'text-size': 13 }} paint={{ 'text-color': c.tinta, 'text-halo-color': c.fondo, 'text-halo-width': 2 }} />
        <Layer id="ruta-tuya" type="circle" filter={['==', ['get', 'yo'], 1]} paint={{ 'circle-radius': 7, 'circle-color': AMARILLO, 'circle-stroke-color': color, 'circle-stroke-width': 3 }} />
        <Layer id="ruta-tuya-nombre" type="symbol" filter={['==', ['get', 'yo'], 1]} layout={{ ...letra, 'text-variable-anchor': ['bottom', 'top', 'right', 'left'] as any, 'text-size': 15 }} paint={{ 'text-color': c.tinta, 'text-halo-color': c.fondo, 'text-halo-width': 2 }} />
      </GeoJSONSource>
      <GeoJSONSource id="ruta-camiones" data={van}>
        <Layer id="ruta-camion" type="circle" paint={{ 'circle-radius': 10, 'circle-color': COLOR[r.id], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 }} />
        <Layer id="ruta-camion-centro" type="circle" paint={{ 'circle-radius': 3.5, 'circle-color': '#ffffff' }} />
      </GeoJSONSource>
    </>
  );
}

/** Vista previa del recorrido; al tocarla se abre en grande y ya se puede mover. */
export function MapaRuta(x: DeRuta) {
  const { c, s } = useTema(), { width, height } = useWindowDimensions(), m = useSafeAreaInsets(), [grande, setGrande] = useState(false), ALTO = 320;
  const puntos = useMemo(() => x.r.sentidos.flatMap((o) => o.traza), [x.r]), nombre = `Mapa del recorrido de ${nombreRuta(x.r)}`;
  const chico = useMemo(() => encuadre(puntos, width - 32, ALTO, 34), [puntos, width]), todo = useMemo(() => encuadre(puntos, width, height - 160, 44), [puntos, width, height]);
  return (
    <>
      <View style={{ height: ALTO, borderRadius: 12, overflow: 'hidden', marginTop: 4, backgroundColor: c.tenue }}>
        {!grande && <Calles fijo inicio={chico} etiqueta={nombre}><Recorrido {...x} /></Calles>}
        <Pressable accessibilityRole="button" accessibilityLabel={`${nombre}. Ver en grande`} onPress={() => setGrande(true)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <View style={{ position: 'absolute', right: 8, top: 8, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tinta }}><Icono n="agrandar" color={c.fondo} /></View></Pressable>
      </View>
      {grande && <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setGrande(false)}><View style={{ flex: 1, backgroundColor: c.fondo }}>
        <View style={{ backgroundColor: COLOR[x.r.id], paddingTop: m.top + 6, paddingBottom: 6, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center' }}>
          <Text accessibilityRole="header" style={[s.marca, { flex: 1, fontSize: 20 }]}>{nombreRuta(x.r)} hacia {x.r.sentidos[x.sentido].hacia}</Text><Toca icono="cerrar" t="Cerrar" color="#fff" onPress={() => setGrande(false)} /></View>
        <View style={{ flex: 1, marginBottom: m.bottom }}><Calles inicio={todo} etiqueta={nombre}><Recorrido {...x} /></Calles></View></View></Modal>}
    </>
  );
}

/** Las alimentadoras, abajo de las líneas: en `tenue` son todas y no compiten; si no, son las de la estación que tocaste. */
function Alimentadoras({ rutas, tenue }: { rutas: Ruta[]; tenue: boolean }) {
  const { c, oscuro } = useTema(), datos = useMemo(() => recorridos(rutas), [rutas]), letras = useMemo(() => claves(rutas), [rutas]), color = c.linea(ALIM);
  return (<>
    <GeoJSONSource id="alimentadoras" data={datos}>
      <Layer id="alimentadora" type="line" beforeId="linea-borde" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': color, 'line-width': tenue ? ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 3] as any : 4, 'line-opacity': tenue ? 0.5 : 1 }} />
    </GeoJSONSource>
    <GeoJSONSource id="alimentadoras-claves" data={letras}>
      <Layer id="alimentadora-clave" type="symbol" beforeId="estacion" minzoom={12} layout={{ 'symbol-placement': 'line', 'symbol-spacing': 220, 'text-field': ['get', 'n'] as any, 'text-font': ['FigtreeFuerte'], 'text-size': 13, 'text-padding': 8 }}
        paint={{ 'text-color': color, 'text-halo-color': oscuro ? '#0c1433' : '#e7ebf5', 'text-halo-width': 2.5 }} />
    </GeoJSONSource>
  </>);
}

type Elegido = { anden: Anden } | { camion: string };
/** Las líneas sobre las calles, con los camiones que alguien comparte. Se toca una estación o un camión para saber más. `ir` no viene si vas a medio viaje. */
export function Mapa({ vivo, reportes, ir, alimentadoras }: { vivo: EnVivo; reportes: Reporte[]; ir?: (k: 'de' | 'a', p: Parada) => void; alimentadoras: (estacion: string) => void }) {
  const { s, c } = useTema(), { width, height } = useWindowDimensions(), camara = useRef<CameraRef>(null), arriba = useSafeAreaInsets().top;
  const conectado = vivo.viejo <= 90, lista = conectado ? vivo.lista : [], [elegido, setElegido] = useState<Elegido | null>(null);
  // Si el camión se deja de compartir, su ficha se quita sola.
  const anden = elegido && 'anden' in elegido ? elegido.anden : null, bus = elegido && 'camion' in elegido ? lista.find((v) => v.id === elegido.camion) : undefined, abierta = !!anden || !!bus;
  const foco = anden ? anden.linea : bus ? numero(bus.linea) : null, suya = bus && alimentadora(bus.linea);
  const [yo, setYo] = useState<Punto | null>(null), [permiso, setPermiso] = useState(0), [nota, setNota] = useState(''), [ocupado, setOcupado] = useState(false), [listo, setListo] = useState(false);
  const inicio = useRef(quedo ?? encuadre(TODO, width, height - 90, 24)).current;
  const acercar = (p: Punto) => camara.current?.easeTo({ center: lonLat(p), zoom: Math.max(15, quedo?.zoom ?? 0), duration: 600 });
  const nuevo = useRef(!quedo); // la primera vez se va solo a donde estás; después respeta lo que estabas viendo
  useEffect(() => seguir(setYo), [permiso]);
  useEffect(() => { if (!yo || !listo || !nuevo.current) return; nuevo.current = false; if (enCaja(yo)) acercar(yo); }, [yo, listo]);
  useEffect(() => { if (!nota) return; const r = setTimeout(() => setNota(''), 5000); return () => clearTimeout(r); }, [nota]);
  useEffect(() => { if (!abierta) return; const b = BackHandler.addEventListener('hardwareBackPress', () => { setElegido(null); return true; }); return () => b.remove(); }, [abierta]);
  const muestra = (p: Punto, min = 0) => { const z = Math.max(min, quedo?.zoom ?? inicio.zoom); camara.current?.easeTo({ center: centroPara(p, z, height * 0.14), zoom: z, duration: 400 }); };
  const elige = (a: Anden) => { setElegido({ anden: a }); muestra([a.lat, a.lon], 14); };
  const toco = (p: Punto) => {
    const t = tocado(p, quedo?.zoom ?? inicio.zoom, lista), v = t && 'camion' in t && lista.find((x) => x.id === t.camion);
    nuevo.current = false; setNota('');
    if (t && 'anden' in t) elige(t.anden); else { setElegido(t); if (v) muestra(dondeVa(v)); }
  };
  const van = useMemo(() => ({ type: 'FeatureCollection' as const, features: lista.map((v) => cosa(dondeVa(v), { color: COLOR[numero(v.linea)], l: numero(v.linea), yo: v.id === bus?.id ? 1 : 0 })) }), [vivo.lista, conectado, bus?.id]);
  const [todas, setTodas] = useState(conTodas), salen = useMemo(() => (anden ? enEstacion(anden.id) : todas && !bus ? RUTAS : []), [anden, todas, !bus]);
  const tenue = (foco === null ? 1 : ['case', ['==', ['get', 'l'], foco], 1, 0.4]) as any; // los de otras líneas también se apagan
  const marca = useMemo(() => ({ type: 'FeatureCollection' as const, features: anden ? [cosa([anden.lat, anden.lon])] : [] }), [anden]);
  const aqui = async () => {
    setNota(''); nuevo.current = false;
    let p = yo;
    if (!p) {
      setOcupado(true);
      try { p = (await ubicar()).punto; setYo(p); setPermiso((n) => n + 1); } catch (x) { setNota(x instanceof Error && x.message.startsWith('Sin permiso') ? x.message : 'No se pudo saber dónde estás. Revisa que la ubicación esté prendida.'); }
      setOcupado(false);
    }
    if (p) { if (enCaja(p)) acercar(p); else setNota('Estás fuera de la zona que cubre el mapa.'); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.fondo }}>
      <Calles inicio={inicio} camara={camara} etiqueta="Mapa de las líneas y sus estaciones" toco={toco} foco={foco} listo={() => setListo(true)} movio={(v, tu) => { quedo = v; if (tu) nuevo.current = false; }}>
        <Alimentadoras rutas={salen} tenue={!anden} />
        <GeoJSONSource id="elegida" data={marca}><Layer id="elegida-punto" type="circle" beforeId="estacion-nombre" paint={{ 'circle-radius': 11, 'circle-color': AMARILLO, 'circle-stroke-color': TINTA, 'circle-stroke-width': 3 }} /></GeoJSONSource>
        {suya && <Recorrido r={suya} sentido={bus.sentido} sube={-1} baja={-1} lista={[]} />}
        <GeoJSONSource id="camiones" data={van}>
          <Layer id="camion" type="circle" paint={{ 'circle-radius': ['case', ['==', ['get', 'yo'], 1], 13, 10], 'circle-color': ['get', 'color'], 'circle-stroke-color': ['case', ['==', ['get', 'yo'], 1], AMARILLO, '#ffffff'], 'circle-stroke-width': 3, 'circle-opacity': tenue, 'circle-stroke-opacity': tenue }} />
          <Layer id="camion-centro" type="circle" paint={{ 'circle-radius': 3.5, 'circle-color': '#ffffff', 'circle-opacity': tenue }} />
        </GeoJSONSource>
        {yo && <GeoJSONSource id="yo" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: lonLat(yo) } }}>
          <Layer id="yo-halo" type="circle" paint={{ 'circle-radius': 20, 'circle-color': AMARILLO, 'circle-opacity': 0.35 }} />
          <Layer id="yo-punto" type="circle" paint={{ 'circle-radius': 8, 'circle-color': AMARILLO, 'circle-stroke-color': TINTA, 'circle-stroke-width': 3 }} />
        </GeoJSONSource>}
      </Calles>
      <Franja linea={1} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: arriba + 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.fondo, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, elevation: 3 }}>
        <Icono n="senal" lado={16} color={c.tinta} /><Text style={[s.datoT, { color: c.tinta }]}>{!conectado ? 'Sin conexión para ver camiones' : !lista.length ? 'Nadie comparte ahora' : lista.length === 1 ? '1 camión compartido' : `${lista.length} camiones compartidos`}</Text></View>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: 30, alignItems: 'flex-end', gap: 10 }}>
        <View pointerEvents="box-none" style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: abierta ? 'flex-end' : 'space-between' }}>
        {!abierta && <Pressable accessibilityRole="switch" accessibilityState={{ checked: todas }} accessibilityLabel="Ver las alimentadoras" onPress={() => { conTodas = !todas; setTodas(conTodas); }}
          style={({ pressed }) => ({ minHeight: 48, borderRadius: 24, elevation: 4, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, backgroundColor: todas ? COLOR[ALIM] : c.fondo, borderWidth: 1, borderColor: todas ? COLOR[ALIM] : c.raya, opacity: pressed ? 0.7 : 1 })}>
          <Icono n="camion" lado={20} color={todas ? '#fff' : c.tinta} /><Text style={{ fontSize: 16, fontWeight: '600', color: todas ? '#fff' : c.tinta }}>Alimentadoras</Text></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Ir a donde estoy" disabled={ocupado} onPress={aqui}
          style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, elevation: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tinta, opacity: pressed || ocupado ? 0.7 : 1 })}><Icono n="centrar" lado={26} color={c.fondo} /></Pressable>
        </View>
        {!!nota && <Text accessibilityLiveRegion="polite" style={[s.aviso, { alignSelf: 'stretch' }]}>{nota}</Text>}
        {anden && <FichaEstacion p={parada(anden.id)!} {...{ vivo, reportes, ir, alimentadoras }} cerrar={() => setElegido(null)} ver={(p) => elige(ANDENES.find((a) => a.id === p.id)!)} />}
        {bus && <FichaCamion v={bus} cerrar={() => setElegido(null)} />}
      </View>
    </View>
  );
}
