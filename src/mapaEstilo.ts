// Cómo se ve el mapa: calles, líneas y estaciones. Todo viene dentro de la app, no se pide nada a internet.
import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import type { Ruta } from './alimentadoras';
import { distancia, type Punto } from './linea';
import { numero, PARADAS, SENTIDOS } from './red';

/** Oeste, sur, este y norte de lo que cubren las calles. La misma que CAJA en scripts/calles.py. */
export const CAJA: [number, number, number, number] = [-98.42, 18.82, -97.98, 19.28];
export const enCaja = ([lat, lon]: Punto) => lon > CAJA[0] && lon < CAJA[2] && lat > CAJA[1] && lat < CAJA[3];

/** Los puntos de una estación. Casi siempre uno; si los andenes quedan lejos uno del otro, los dos, cada uno con su rumbo. */
export type Anden = { id: string; linea: number; nombre: string; hacia?: string; lat: number; lon: number };
export const ANDENES: Anden[] = PARADAS.flatMap((p): Anden[] => {
  const v = SENTIDOS.filter((s) => numero(s.linea) === p.linea).flatMap((s) => s.estaciones.filter((e) => e.nombre === p.nombre).map((e) => ({ id: p.id, linea: p.linea, nombre: p.nombre, hacia: s.hacia, lat: e.lat, lon: e.lon })));
  const lejos = v.filter((x, i) => v.slice(0, i).every((y) => distancia([x.lat, x.lon], [y.lat, y.lon]) > 70));
  return lejos.length > 1 ? lejos : [{ ...v[0], hacia: undefined, lat: v.reduce((t, x) => t + x.lat, 0) / v.length, lon: v.reduce((t, x) => t + x.lon, 0) / v.length }];
});
const TERMINALES = new Set(SENTIDOS.flatMap((s) => [s.estaciones[0], s.estaciones.at(-1)!].map((e) => `${numero(s.linea)}|${e.nombre}`)));

/** El centro y el acercamiento con que se ven todos esos puntos en un cuadro de `w` por `h`. */
export function encuadre(p: Punto[], w: number, h: number, orilla = 40): { center: [number, number]; zoom: number } {
  const X = p.map(([, lon]) => (lon + 180) / 360), Y = p.map(([lat]) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2);
  const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const k = Math.min((w - 2 * orilla) / Math.max(x1 - x0, 1e-7), (h - 2 * orilla) / Math.max(y1 - y0, 1e-7));
  return { center: [((x0 + x1) / 2) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - y0 - y1))) * 180) / Math.PI], zoom: Math.max(10, Math.min(16, Math.log2(k / 512))) };
}
/** El centro que deja un punto `alto` puntos de pantalla arriba del medio, para que no lo tape lo que sale abajo. */
export function centroPara([lat, lon]: Punto, zoom: number, alto: number): [number, number] {
  const y = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2 + alto / (512 * 2 ** zoom);
  return [lon, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
}
export const TODO: Punto[] = SENTIDOS.flatMap((s) => s.traza);

const punto = (lon: number, lat: number) => ({ type: 'Point' as const, coordinates: [lon, lat] });
export const LINEAS = { type: 'FeatureCollection' as const, features: SENTIDOS.map((s) => ({ type: 'Feature' as const, properties: { l: numero(s.linea) }, geometry: { type: 'LineString' as const, coordinates: s.traza.map(([lat, lon]) => [lon, lat]) } })) };
export const ESTACIONES = { type: 'FeatureCollection' as const, features: ANDENES.map((a) => ({ type: 'Feature' as const, properties: { l: a.linea, n: a.nombre, h: a.hacia ? `hacia ${a.hacia}` : '', t: TERMINALES.has(a.id) ? 0 : 1 }, geometry: punto(a.lon, a.lat) })) };

/** Los recorridos de esas alimentadoras, con su clave. */
export const recorridos = (rutas: Ruta[]) => ({ type: 'FeatureCollection' as const, features: rutas.flatMap((r) => r.sentidos.map((s) => ({ type: 'Feature' as const, properties: { n: r.clave }, geometry: { type: 'LineString' as const, coordinates: s.traza.map(([lat, lon]) => [lon, lat]) } }))) });

/** El trazo con un punto cada 80 m o menos. */
const seguido = (t: Punto[]) => t.flatMap((b, i): Punto[] => {
  if (!i) return [b];
  const a = t[i - 1], n = Math.ceil(distancia(a, b) / 80);
  return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]);
});
const celda = ([lat, lon]: Punto, i = 0, j = 0) => `${Math.floor(lat / 0.0012) + i},${Math.floor(lon / 0.0012) + j}`; // unos 130 m
let ocupadas: Set<string> | undefined;
/** Por ahí va una línea: una clave taparía sus estaciones, o ellas a la clave. */
export const juntoALinea = (p: Punto) => {
  const o = (ocupadas ??= new Set(SENTIDOS.flatMap((s) => seguido(s.traza).map((x) => celda(x)))));
  return [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => o.has(celda(p, i, j))));
};
/** Dónde va la clave de cada alimentadora: solo los pedazos que no van junto a una línea. */
export const claves = (rutas: Ruta[]) => ({ type: 'FeatureCollection' as const, features: rutas.flatMap((r) => r.sentidos.flatMap((s) => {
  const libres: Punto[][] = [[]];
  for (const p of seguido(s.traza)) { if (!juntoALinea(p)) libres.at(-1)!.push(p); else if (libres.at(-1)!.length) libres.push([]); }
  return libres.filter((x) => x.length > 1).map((x) => ({ type: 'Feature' as const, properties: { n: r.clave }, geometry: { type: 'LineString' as const, coordinates: x.map(([lat, lon]) => [lon, lat]) } }));
})) });

type Colores = { fondo: string; tinta: string; suave: string; linea: (n: number) => string };
const de = (z: number, a: number, b: number) => ['interpolate', ['exponential', 1.6], ['zoom'], z, a, 18, b] as any; // ancho según el acercamiento
/** `base` es de dónde salen las calles y las letras: adentro de la app. */
export function estilo(c: Colores, oscuro: boolean, base = 'asset://mapa'): StyleSpecification {
  const m = oscuro ? { suelo: '#0c1433', verde: '#12283a', agua: '#16305c', chica: '#1f2a57', calle: '#26336a', avenida: '#31407f', via: '#3f5096', borde: '#0c1433' }
    : { suelo: '#e7ebf5', verde: '#cfe6d3', agua: '#b0cff0', chica: '#ffffff', calle: '#ffffff', avenida: '#ffffff', via: '#fff0b8', borde: '#cbd3e6' };
  const calle = (id: string, clases: string[], z: number, a: number, b: number, pinta: string) => ({ id, type: 'line' as const, source: 'calles', 'source-layer': 'calles', minzoom: z, filter: ['match', ['get', 'c'], clases, true, false] as any,
    layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const }, paint: { 'line-color': pinta, 'line-width': de(z, a, b) } });
  const letrero = (id: string, clases: string[], z: number, t: number) => ({ id, type: 'symbol' as const, source: 'calles', 'source-layer': 'calles', minzoom: z, filter: ['all', ['has', 'n'], ['match', ['get', 'c'], clases, true, false]] as any,
    layout: { 'symbol-placement': 'line' as const, 'text-field': ['get', 'n'] as any, 'text-font': ['Figtree'], 'text-size': t, 'symbol-spacing': 320, 'text-max-angle': 30 }, paint: { 'text-color': c.suave, 'text-halo-color': m.suelo, 'text-halo-width': 1.5 } });
  return {
    version: 8, glyphs: `${base}/letras/{fontstack}/{range}.pbf`,
    sources: {
      calles: { type: 'vector', tiles: [`${base}/calles/{z}/{x}/{y}.pbf`], minzoom: 9, maxzoom: 14, bounds: CAJA },
    },
    layers: [
      { id: 'suelo', type: 'background', paint: { 'background-color': m.suelo } },
      { id: 'verde', type: 'fill', source: 'calles', 'source-layer': 'verde', paint: { 'fill-color': m.verde } },
      { id: 'agua', type: 'fill', source: 'calles', 'source-layer': 'agua', paint: { 'fill-color': m.agua } },
      { id: 'rios', type: 'line', source: 'calles', 'source-layer': 'rios', paint: { 'line-color': m.agua, 'line-width': de(11, 1, 8) } },
      // Todos los bordes van abajo de todas las calles: así los cruces quedan limpios.
      calle('borde-chica', ['chica'], 15, 1.5, 15, m.borde), calle('borde-calle', ['calle'], 14, 2, 19, m.borde), calle('borde-avenida', ['avenida', 'via'], 12, 2, 26, m.borde),
      calle('chica', ['chica'], 13, 0.6, 12, m.chica), calle('calle', ['calle'], 12, 0.7, 16, m.calle), calle('avenida', ['avenida'], 10, 0.6, 22, m.avenida), calle('via', ['via'], 9, 0.8, 22, m.via),
      letrero('nombre-avenida', ['avenida', 'via'], 13, 12), letrero('nombre-calle', ['calle'], 14.5, 12), letrero('nombre-chica', ['chica'], 16, 12),
    ],
  };
}

/** Las líneas y las estaciones, aparte de las calles para poder apagarlas sin volver a cargar el mapa. Con `foco` solo esa línea conserva su color. */
export function red(c: Colores, oscuro: boolean, foco: number | null) {
  const apagado = oscuro ? '#56618f' : '#a3acc6', halo = oscuro ? '#0c1433' : '#e7ebf5', redondo = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  const color = ['match', ['get', 'l'], ...[1, 2, 3, 4].flatMap((n) => [n, foco === null || foco === n ? c.linea(n) : apagado]), c.tinta] as any;
  const arriba = ['case', ['==', ['get', 'l'], foco ?? 0], 1, 0] as any; // la encendida se dibuja encima de las demás
  return {
    borde: { layout: redondo, paint: { 'line-color': halo, 'line-width': de(10, 4.5, 13) } },
    linea: { layout: { ...redondo, 'line-sort-key': arriba }, paint: { 'line-color': color, 'line-width': de(10, 3, 9) } },
    estacion: { layout: { 'circle-sort-key': arriba }, paint: { 'circle-color': c.fondo, 'circle-stroke-color': color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 13, 4, 16, 8] as any, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 13, 2, 16, 3] as any } },
    nombre: {
      filter: ['any', ['==', ['get', 't'], 0], ['>=', ['zoom'], 13]] as any,
      // Si dos nombres no caben, gana el de la línea encendida, y luego el de la terminal.
      layout: { 'text-field': ['step', ['zoom'], ['get', 'n'], 15.5, ['case', ['==', ['get', 'h'], ''], ['get', 'n'], ['concat', ['get', 'n'], '\n', ['get', 'h']]]] as any, 'text-font': ['FigtreeFuerte'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 12, 16, 15] as any,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'] as any, 'text-radial-offset': 0.8, 'text-justify': 'auto' as const, 'text-max-width': 9, 'symbol-sort-key': ['-', ['get', 't'], ['*', 2, arriba]] as any, 'text-padding': 4 },
      paint: { 'text-color': foco === null ? color : ['case', ['==', ['get', 'l'], foco], color, c.suave] as any, 'text-halo-color': halo, 'text-halo-width': 2 },
    },
  };
}
