// Une las alimentadoras con las líneas: lugares a los que se puede ir y viajes que usan las dos cosas.
// El planeador de las líneas sigue en src/red.ts; este solo opina cuando una alimentadora de verdad ayuda.
import { alimentadora, esAlimentadora, plano, rango, RUTAS, tambien } from './alimentadoras';
import { distancia, minutos, segundosEntre, type Estacion, type Punto, type Sentido } from './linea';
import { duracion, medidosDe, PARADAS, parada, paradaCercana, rutaDesde, SENTIDOS, sirven, velBase, type Medidos, type Parada, type Tramo } from './red';

const pt = (e: { lat: number; lon: number }): Punto => [e.lat, e.lon];
export const ALIM = 1000; // la "línea" de una parada de alimentadora, sin decir cuál

/** Las esquinas donde para alguna alimentadora. Las que están en una estación ya salen como estación. */
export type Esquina = Parada & { rutas: number[] };
export const ESQUINAS: Esquina[] = [];
const porNombre = new Map<string, Esquina[]>(), estacion = new Map(PARADAS.map((p) => [p.nombre, p]));
for (const r of RUTAS) for (const s of r.sentidos) for (const e of s.estaciones) {
  const t = estacion.get(e.nombre);
  if (t && distancia(pt(t), pt(e)) < 500) continue;
  const van = porNombre.get(e.nombre) ?? [], ya = van.find((x) => distancia(pt(x), pt(e)) < 250);
  if (ya) { if (!ya.rutas.includes(r.id)) ya.rutas.push(r.id); continue; }
  const n: Esquina = { id: `a|${e.nombre}|${e.lat.toFixed(3)},${e.lon.toFixed(3)}`, linea: ALIM, nombre: e.nombre, lat: e.lat, lon: e.lon, rutas: [r.id] };
  ESQUINAS.push(n); porNombre.set(e.nombre, [...van, n]);
}
const porId = new Map(ESQUINAS.map((e) => [e.id, e]));
/** Una estación o una esquina por su id. Si la esquina se movió un poco con datos nuevos, se busca por nombre. */
export const lugar = (id: string): Parada | undefined => parada(id) ?? porId.get(id) ?? (id.startsWith('a|') ? porNombre.get(id.split('|')[1])?.[0] : undefined);
export const claves = (e: Esquina) => e.rutas.map((r) => alimentadora(r)!.clave).join(', ');

export type Colonia = { parada: Parada; titulo: string; detalle: string };
/** Esquinas y colonias que coinciden con lo escrito. Primero las colonias: es como la gente dice a dónde va. */
export function buscarEsquinas(q: string, tope = 40): Colonia[] {
  const t = plano(q);
  if (t.length < 3) return [];
  const palabras = t.split(' '), tiene = (x: string) => { const y = plano(x); return palabras.every((w) => y.includes(w)); }, r: Colonia[] = [];
  for (const x of RUTAS) for (const s of x.sentidos) {
    const f = s.estaciones.at(-1)!, p = ESQUINAS.find((e) => e.rutas.includes(x.id) && e.nombre === f.nombre);
    if (!p || !tiene(s.hacia)) continue;
    const ya = r.find((y) => y.parada === p && y.titulo === s.hacia);
    if (ya) ya.detalle = ya.detalle.replace('termina la', 'terminan la').replace(', en ', ` y la ${x.clave}, en `);
    else r.push({ parada: p, titulo: s.hacia, detalle: `Donde termina la ${x.clave}, en ${f.nombre}` });
  }
  for (const e of ESQUINAS) if (tiene(e.nombre)) { if (r.length >= tope) break; r.push({ parada: e, titulo: e.nombre, detalle: `Pasa ${claves(e)}` }); }
  return r;
}

const A_PIE = 500; // metros máximos a una parada de alimentadora
/** La estación más cercana, o la esquina si ninguna estación queda a la mano. */
export function cercana(p: Punto): { q: Parada; d: number } {
  const t = paradaCercana(p), e = t.d <= 1500 ? null : esquina(p);
  return e && e.d <= A_PIE ? e : t;
}
const esquina = (p: Punto) => ESQUINAS.map((q) => ({ q, d: distancia(p, pt(q)) })).reduce((a, b) => (b.d < a.d ? b : a));
/** Dónde te dejó un camión, para seguir desde ahí. */
export function dondeQuedaste(p: Punto): Parada | undefined { return [paradaCercana(p), esquina(p)].find((x) => x.d < 250)?.q; }
/** Como `rutaDesde`, pero también cuando sales o llegas a una esquina. */
export function acomoda(p: Punto, de: Parada, a: Parada): [Parada, Parada] | null {
  const r = rutaDesde(p, de, a);
  if (r) return r;
  const c = cercana(p);
  return c.d <= 1500 && c.q.id !== a.id && combinar(p, a) ? [c.q, a] : null;
}

const TODOS: Sentido[] = [...SENTIDOS, ...RUTAS.flatMap((r) => r.sentidos)];
const nodos = TODOS.flatMap((s) => s.estaciones.map((e, k) => ({ s, e, k })));
const inicio = TODOS.reduce<number[]>((l, s) => [...l, l.at(-1)! + s.estaciones.length], [0]);
// Rejilla de unos 300 m, para no comparar cada parada contra las demás.
const CAMBIO = 300, G = 0.0028, celda = (la: number, lo: number) => `${la},${lo}`, rejilla = new Map<string, number[]>();
nodos.forEach(({ e }, i) => { const k = celda(Math.floor(e.lat / G), Math.floor(e.lon / G)), l = rejilla.get(k); if (l) l.push(i); else rejilla.set(k, [i]); });
const juntos = new Map<number, { j: number; d: number }[]>();
function vecinos(i: number) {
  const ya = juntos.get(i);
  if (ya) return ya;
  const n = nodos[i], la = Math.floor(n.e.lat / G), lo = Math.floor(n.e.lon / G), r: { j: number; d: number }[] = [];
  for (let a = la - 1; a <= la + 1; a++) for (let b = lo - 1; b <= lo + 1; b++) for (const j of rejilla.get(celda(a, b)) ?? []) {
    const m = nodos[j], d = m.s === n.s ? Infinity : distancia(pt(n.e), pt(m.e));
    // Igual que en src/red.ts: en Camacho no se cruza la avenida.
    if (d <= CAMBIO && !(n.s.linea === 6 && m.s.linea === 3 && m.s.sentido === 1 && n.e.nombre === 'C.C. Camacho Espíritu')) r.push({ j, d });
  }
  juntos.set(i, r);
  return r;
}

type Paso = { previo: Paso | null; s: Sentido; sube: number; baja: number };
// Segundos. Caminar pesa un poco más que lo que tarda; subirse trae la espera, y la de una alimentadora es más larga y nadie la publica.
// Cambiar en el mismo lugar es más fácil que irse a buscar otra esquina.
const ANDAR = 1, OTRA_ESQUINA = 180, ESPERA = { linea: 300, alim: 600 }, TRANSBORDO = 300, SUBIDAS = 4;
/** El viaje de menor costo, por rondas: con un camión, con dos… */
function busca(p: Punto, a: Punto, lejosLinea: number, conAlim: boolean): { costo: number; paso: Paso } | null {
  const cuantos = conAlim ? TODOS.length : SENTIDOS.length, llega = new Float64Array(nodos.length).fill(Infinity), entra = new Float64Array(nodos.length).fill(Infinity);
  const paso: (Paso | null)[] = [], de: (Paso | null)[] = [];
  nodos.forEach((n, i) => { const d = distancia(p, pt(n.e)); if (d <= (esAlimentadora(n.s.linea) ? A_PIE : lejosLinea)) entra[i] = d * ANDAR; });
  for (let ronda = 0; ronda < SUBIDAS; ronda++) {
    const nuevos: number[] = [];
    for (let x = 0; x < cuantos; x++) {
      const s = TODOS[x], v = velBase(s.linea), espera = (esAlimentadora(s.linea) ? ESPERA.alim : ESPERA.linea) + (ronda ? TRANSBORDO : 0);
      let va = Infinity, sube = 0, desde: Paso | null = null;
      for (let k = 0, i = inicio[x]; k < s.estaciones.length; k++, i++) {
        if (k) va += (s.estaciones[k].metros - s.estaciones[k - 1].metros) / v;
        if (va < llega[i] - 1) { llega[i] = va; paso[i] = { previo: desde, s, sube, baja: k }; nuevos.push(i); }
        if (entra[i] + espera < va) { va = entra[i] + espera; sube = k; desde = de[i] ?? null; }
      }
    }
    entra.fill(Infinity);
    for (const i of nuevos) for (const { j, d } of vecinos(i)) { const c = llega[i] + d * ANDAR + (d > 80 ? OTRA_ESQUINA : 0); if (c < entra[j]) { entra[j] = c; de[j] = paso[i]!; } }
  }
  let costo = Infinity, fin = -1;
  nodos.forEach((n, i) => { const c = llega[i] + distancia(a, pt(n.e)) * ANDAR; if (distancia(a, pt(n.e)) <= A_PIE && c < costo) { costo = c; fin = i; } });
  return fin < 0 ? null : { costo, paso: paso[fin]! };
}

const VALE = 480; // con cuántos segundos de ahorro vale la pena proponer otra cosa
/**
 * Un viaje que usa alimentadoras, si con ellas llegas bastante antes que solo por las líneas o si es la única manera.
 * `lejosLinea` es cuánto caminarías a una estación: más si sabemos dónde estás.
 */
export function combinar(p: Punto, a: Parada, lejosLinea = 1500): Tramo[] | null {
  if (distancia(p, pt(a)) <= CAMBIO) return null;
  const con = busca(p, pt(a), lejosLinea, true);
  if (!con) return null;
  const tramos: Tramo[] = [];
  for (let x: Paso | null = con.paso; x; x = x.previo) tramos.unshift({ linea: x.s.linea, sentido: x.s.sentido, sube: x.s.estaciones[x.sube], baja: x.s.estaciones[x.baja] });
  // Nadie camina una esquina de más por ahorrarse unos metros de camión: se sube en la parada que le queda más pegada,
  // o a unos pasos de ella si por ahí pasan más rutas que le sirven.
  tramos.forEach((t, i) => {
    if (!esAlimentadora(t.linea)) return;
    const o = i ? pt(tramos[i - 1].baja) : p, lejos = (e: Estacion) => distancia(o, pt(e)), hay = alimentadora(t.linea)!.sentidos[t.sentido].estaciones.filter((e) => e === t.sube || (Math.abs(t.sube.metros - e.metros) < 1500 && e.metros < t.baja.metros - 300));
    const min = Math.min(...hay.map(lejos)), n = (e: Estacion) => opciones({ ...t, sube: e }).length;
    t.sube = hay.filter((e) => lejos(e) <= min + 80).sort((x, y) => n(y) - n(x) || lejos(x) - lejos(y))[0];
  });
  const aEsquina = a.linea >= ALIM;
  if (!aEsquina && !tramos.some((t) => esAlimentadora(t.linea))) return null;
  const sin = busca(p, pt(a), lejosLinea, false);
  return !sin || aEsquina || sin.costo - con.costo >= VALE ? tramos : null;
}

/** Todo lo que te sirve para un tramo: en una alimentadora, también las otras que hacen lo mismo. */
export function opciones(t: Tramo): { s: Sentido; sube: Estacion; baja: Estacion }[] {
  if (!esAlimentadora(t.linea)) return sirven(t).map(({ s, sube }) => ({ s, sube, baja: s.estaciones.find((e) => e.nombre === t.baja.nombre)! }));
  const s = alimentadora(t.linea)!.sentidos[t.sentido], largo = t.baja.metros - t.sube.metros;
  return [{ s, sube: t.sube, baja: t.baja }, ...tambien(s, t.sube, t.baja).flatMap(({ s: o, i }) => {
    const sube = o.estaciones[i], baja = o.estaciones.slice(i + 1).reduce((x, y) => (distancia(pt(y), pt(t.baja)) < distancia(pt(x), pt(t.baja)) ? y : x));
    return baja.metros - sube.metros <= largo * 1.3 + 800 ? [{ s: o, sube, baja }] : []; // si da toda la vuelta no sirve
  })];
}

/** Lo que dura el viaje sin las esperas. Con alimentadoras es un rango, porque van entre el tráfico. */
export function tarda(r: Tramo[], m: Medidos = {}) {
  const todo = duracion(r, m), ali = r.filter((t) => esAlimentadora(t.linea)).reduce((x, t) => x + segundosEntre(t.sube.metros, t.baja.metros, velBase(t.linea), medidosDe(m, t.linea, t.sentido)), 0);
  if (!ali) return minutos(Math.max(60, todo));
  if (ali === todo) return rango(Math.max(60, todo));
  const n = (x: number) => Math.max(1, Math.round(x / 60)), a = n(todo - ali * 0.2), b = n(todo + ali * 0.4);
  return b - a < 2 ? `${b} min` : `${a} a ${b} min`;
}
