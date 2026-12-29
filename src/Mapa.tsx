import { Camera, GeoJSONSource, Layer, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, useWindowDimensions, View } from 'react-native';
import { Icono } from './Icono';
import type { Punto } from './linea';
import { CAJA, enCaja, estilo } from './mapaEstilo';
import { AMARILLO, Franja, Text, TINTA, useTema } from './ui';
import { seguir, ubicar } from './viaje';

// El mapa se quita al cambiar de pestaña, para no gastar batería. Aquí se acuerda de dónde lo dejaste.
let quedo: { center: [number, number]; zoom: number } | null = null;
const CENTRO: [number, number] = [-98.2012, 19.0533], ANCHO = 0.19; // las cuatro líneas; ANCHO, en grados
const lonLat = ([lat, lon]: Punto): [number, number] => [lon, lat];

export function Mapa() {
  const { s, c, oscuro } = useTema(), { width } = useWindowDimensions(), camara = useRef<CameraRef>(null);
  const [yo, setYo] = useState<Punto | null>(null), [permiso, setPermiso] = useState(0), [nota, setNota] = useState(''), [ocupado, setOcupado] = useState(false), [listo, setListo] = useState(false);
  const mapa = useMemo(() => estilo(c, oscuro), [c, oscuro]);
  const inicio = useRef(quedo ?? { center: CENTRO, zoom: Math.log2((360 * width) / (512 * ANCHO)) }).current;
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
      <Map style={{ flex: 1 }} mapStyle={mapa} logo={false} attribution={false} compass={false} onDidFinishLoadingMap={() => setListo(true)} touchRotate={false} touchPitch={false} accessibilityLabel="Mapa de las líneas y sus estaciones"
        onRegionDidChange={({ nativeEvent: e }) => { quedo = { center: e.center as [number, number], zoom: e.zoom }; if (e.userInteraction) nuevo.current = false; }}>
        <Camera ref={camara} initialViewState={inicio} minZoom={9.5} maxZoom={18} maxBounds={CAJA} />
        {yo && <GeoJSONSource id="yo" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: lonLat(yo) } }}>
          <Layer id="yo-halo" type="circle" paint={{ 'circle-radius': 20, 'circle-color': AMARILLO, 'circle-opacity': 0.35 }} />
          <Layer id="yo-punto" type="circle" paint={{ 'circle-radius': 8, 'circle-color': AMARILLO, 'circle-stroke-color': TINTA, 'circle-stroke-width': 3 }} />
        </GeoJSONSource>}
      </Map>
      <Franja linea={1} />
      <Pressable accessibilityRole="link" onPress={() => { Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => {}); }} hitSlop={10} style={{ position: 'absolute', left: 0, bottom: 0, backgroundColor: `${c.fondo}cc`, paddingHorizontal: 8, paddingVertical: 3, borderTopRightRadius: 6 }}>
        <Text style={{ fontSize: 12, color: c.suave }}>© OpenStreetMap, Overture Maps</Text></Pressable>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: 30, alignItems: 'flex-end', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ir a donde estoy" disabled={ocupado} onPress={aqui}
          style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, elevation: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: c.tinta, opacity: pressed || ocupado ? 0.7 : 1 })}><Icono n="centrar" lado={26} color={c.fondo} /></Pressable>
        {!!nota && <Text accessibilityLiveRegion="polite" style={[s.aviso, { alignSelf: 'stretch' }]}>{nota}</Text>}
      </View>
    </View>
  );
}
