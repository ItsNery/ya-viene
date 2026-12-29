// Las alimentadoras e integradoras. Van aparte de src/red.ts: no entran al planeador ni a los transbordos.
import datos from './alimentadoras.json';
import { acumular, distancia, proyectar, tolerancia, type Estacion, type Lectura, type Punto, type Sentido } from './linea';

/** `conecta` son paradas de src/red.ts, como "2|Yucatán". */
export type Ruta = { id: number; clave: string; entre: string[]; conecta: string[]; sentidos: Sentido[] };
export const RUTAS: Ruta[] = datos.rutas.map((r) => ({
  id: r.id, clave: r.clave, entre: r.entre, conecta: r.conecta, sentidos: r.sentidos.map((s, i) => {
    const traza: Punto[] = [];
    for (let j = 0; j < s.traza.length; j += 2) traza.push([s.traza[j], s.traza[j + 1]]);
    const estaciones = s.paradas.map(([metros, k]): Estacion => { const [nombre, lat, lon] = datos.paradas[k] as [string, number, number]; return { nombre, lat, lon, metros }; });
    return { linea: r.id, sentido: i as 0 | 1, hacia: s.hacia, traza, acum: acumular(traza), estaciones };
  }),
}));
/** Las troncales van del 1 al 6; estas, de mil en adelante. */
export const esAlimentadora = (linea: number) => linea >= 1000;
const porId = new Map(RUTAS.map((r) => [r.id, r]));
export const alimentadora = (id: number) => porId.get(id);
export const nombreRuta = (r: Ruta) => (r.clave[0] === 'I' ? `Integradora ${r.clave.slice(1)}` : r.clave);

const pt = (e: Estacion): Punto => [e.lat, e.lon];
/** La parada más cercana donde subirse: la última no, porque ahí termina. */
export function masCerca(s: Sentido, p: Punto) {
  let mejor = { i: 0, d: Infinity };
  s.estaciones.slice(0, -1).forEach((e, i) => { const d = distancia(p, pt(e)); if (d < mejor.d) mejor = { i, d }; });
  return mejor;
}
const LEJOS = 5000;
/** El sentido y la parada que más probablemente quieres: el que pasa más cerca de ti. Si a ese ya casi se le acaba el recorrido, el de regreso. A más de 5 km no adivina: empieza desde la primera. */
export function propone(r: Ruta, p: Punto | null): { sentido: 0 | 1; sube: number } {
  if (!p) return { sentido: 0, sube: 0 };
  const x = r.sentidos.map((s, n) => ({ ...masCerca(s, p), n: n as 0 | 1, faltan: s.estaciones.length })).sort((a, b) => a.d - b.d), quedan = (y: (typeof x)[number]) => y.faltan - 1 - y.i;
  if (x[0].d > LEJOS) return { sentido: 0, sube: 0 };
  const y = x[1] && quedan(x[0]) < 4 && x[1].d <= x[0].d + 500 && quedan(x[1]) > quedan(x[0]) ? x[1] : x[0];
  return { sentido: y.n, sube: y.i };
}

export type Paso = { s: Sentido; i: number; d: number };
const CERCA = 500;
/** Las que pasan a pie de ti, una vez por ruta y sentido. */
export const cercaDe = (p: Punto): Paso[] => RUTAS.flatMap((r) => r.sentidos.map((s) => ({ s, ...masCerca(s, p) }))).filter((x) => x.d <= CERCA).sort((a, b) => a.d - b.d);
/** Otras rutas que pasan por donde esperas y llegan a donde bajas. */
export function tambien(s: Sentido, sube: Estacion, baja: Estacion): Paso[] {
  return RUTAS.filter((r) => r.id !== s.linea).flatMap((r) => r.sentidos.flatMap((o) => {
    const i = o.estaciones.findIndex((e) => distancia(pt(e), pt(sube)) < 70);
    return i >= 0 && o.estaciones.slice(i + 1).some((e) => distancia(pt(e), pt(baja)) < 120) ? [{ s: o, i, d: distancia(pt(o.estaciones[i]), pt(sube)) }] : [];
  }));
}
export const enEstacion = (parada: string) => RUTAS.filter((r) => r.conecta.includes(parada));

export const plano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const indice = RUTAS.map((r) => ({ r, clave: plano(r.clave), nombre: plano(`${nombreRuta(r)} ${r.entre.join(' ')}`), paradas: r.sentidos.flatMap((s, k) => s.estaciones.map((e, i) => ({ k: k as 0 | 1, i, n: e.nombre, p: plano(e.nombre) }))) }));
export type Hallazgo = { r: Ruta; pasa?: string; sentido?: 0 | 1; sube?: number };
/** Por número, colonia, estación o calle. Primero la que se llama así. */
export function buscar(q: string): Hallazgo[] {
  const t = plano(q), palabras = t.split(' ');
  if (!t) return RUTAS.map((r) => ({ r }));
  const tiene = (x: string) => palabras.every((w) => x.includes(w));
  const hay = indice.flatMap(({ r, clave, nombre, paradas }): (Hallazgo & { peso: number })[] => {
    if (clave === t.replace(' ', '')) return [{ r, peso: 0 }];
    if (tiene(nombre)) return [{ r, peso: clave.startsWith(t) ? 1 : 2 }];
    const e = paradas.find((x) => tiene(x.p));
    return e ? [{ r, pasa: e.n, sentido: e.k, sube: Math.min(e.i, r.sentidos[e.k].estaciones.length - 2), peso: 3 }] : [];
  });
  return hay.sort((a, b) => a.peso - b.peso).map(({ peso, ...x }) => x);
}

/** Dónde va sobre el recorrido quien se acaba de subir. Null si no está en él: así no se comparte desde otro lado. */
export function abordar(s: Sentido, sube: Estacion, baja: Estacion, l: Lectura) {
  // Primero cerca de su parada: el recorrido a veces pasa dos veces por la misma calle.
  for (const [min, max] of [[sube.metros - 300, sube.metros + 1500], [0, baja.metros]]) {
    const q = proyectar(l.punto, s.traza, s.acum, Math.max(0, min), Math.min(max, baja.metros));
    if (q.lejos <= tolerancia(l.precision) && baja.metros - q.metros > 60) return { s, metros: q.metros, destino: baja, lejos: q.lejos };
  }
  return null;
}

/** Van entre el tráfico: mejor un rango que un número que no se va a cumplir. */
export function rango(seg: number) {
  if (seg < 60) return 'Ya llega';
  const a = Math.max(1, Math.round((seg * 0.8) / 60)), b = Math.max(1, Math.round((seg * 1.4) / 60));
  return a === b ? `${a} min` : `${a} a ${b} min`;
}
