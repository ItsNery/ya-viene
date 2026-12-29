import { Camera, GeoJSONSource, Layer, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { Linking, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nombreRuta, type Ruta } from './alimentadoras';
import { Icono } from './Icono';
import { puntoEn, type Camion, type Punto } from './linea';
import { CAJA, enCaja, encuadre, estilo, TODO } from './mapaEstilo';
import { AMARILLO, COLOR, Franja, Text, TINTA, Toca, useTema } from './ui';
import { seguir, ubicar } from './viaje';

// El mapa se quita al cambiar de pestaña, para no gastar batería. Aquí se acuerda de dónde lo dejaste.
type Vista = { center: [number, number]; zoom: number };
let quedo: Vista | null = null;
const lonLat = ([lat, lon]: Punto): [number, number] => [lon, lat];

/** Las calles con las líneas encima. `fijo` no se mueve: es una vista previa. */
function Calles({ inicio, camara, fijo, etiqueta, listo, movio, children }: { inicio: Vista; camara?: Ref<CameraRef>; fijo?: boolean; etiqueta: string; listo?: () => void; movio?: (v: Vista, tu: boolean) => void; children?: ReactNode }) {
  const { c, oscuro } = useTema(), mapa = useMemo(() => estilo(c, oscuro), [c, oscuro]);
  return (
    <>
      <Map style={{ flex: 1 }} mapStyle={mapa} logo={false} attribution={false} compass={false} touchRotate={false} touchPitch={false} dragPan={!fijo} touchZoom={!fijo} doubleTapZoom={!fijo} doubleTapHoldZoom={!fijo} accessibilityLabel={etiqueta}
        onDidFinishLoadingMap={listo} onRegionDidChange={({ nativeEvent: e }) => movio?.({ center: e.center as [number, number], zoom: e.zoom }, e.userInteraction)}>
        <Camera ref={camara} initialViewState={inicio} minZoom={10} maxZoom={18} maxBounds={CAJA} />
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
        <Layer id="ruta-parada" type="circle" minzoom={13} filter={['==', ['get', 'yo'], 0]} paint={{ 'circle-radius': 4, 'circle-color': c.fondo, 'circle-stroke-color': color, 'circle-stroke-width': 2 }} />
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

export function Mapa() {
  const { s, c } = useTema(), { width, height } = useWindowDimensions(), camara = useRef<CameraRef>(null);
  const [yo, setYo] = useState<Punto | null>(null), [permiso, setPermiso] = useState(0), [nota, setNota] = useState(''), [ocupado, setOcupado] = useState(false), [listo, setListo] = useState(false);
  const inicio = useRef(quedo ?? encuadre(TODO, width, height - 90, 24)).current;
  const acercar = (p: Punto) => camara.current?.easeTo({ center: lonLat(p), zoom: Math.max(15, quedo?.zoom ?? 0), duration: 600 });
  const nuevo = useRef(!quedo); // la primera vez se va solo a donde estás; después respeta lo que estabas viendo
  useEffect(() => seguir(setYo), [permiso]);
  useEffect(() => { if (!yo || !listo || !nuevo.current) return; nuevo.current = false; if (enCaja(yo)) acercar(yo); }, [yo, listo]);
  useEffect(() => { if (!nota) return; const r = setTimeout(() => setNota(''), 5000); return () => clearTimeout(r); }, [nota]);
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
      <Calles inicio={inicio} camara={camara} etiqueta="Mapa de las líneas y sus estaciones" listo={() => setListo(true)} movio={(v, tu) => { quedo = v; if (tu) nuevo.current = false; }}>
        {yo && <GeoJSONSource id="yo" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: lonLat(yo) } }}>
          <Layer id="yo-halo" type="circle" paint={{ 'circle-radius': 20, 'circle-color': AMARILLO, 'circle-opacity': 0.35 }} />
          <Layer id="yo-punto" type="circle" paint={{ 'circle-radius': 8, 'circle-color': AMARILLO, 'circle-stroke-color': TINTA, 'circle-stroke-width': 3 }} />
        </GeoJSONSource>}
      </Calles>
      <Franja linea={1} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: 30, alignItems: 'flex-end', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ir a donde estoy" disabled={ocupado} onPress={aqui}
          style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, elevation: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tinta, opacity: pressed || ocupado ? 0.7 : 1 })}><Icono n="centrar" lado={26} color={c.fondo} /></Pressable>
        {!!nota && <Text accessibilityLiveRegion="polite" style={[s.aviso, { alignSelf: 'stretch' }]}>{nota}</Text>}
      </View>
    </View>
  );
}
