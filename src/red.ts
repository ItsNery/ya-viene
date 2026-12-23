// La red precargada: líneas, paradas, planeador y detección de línea.
import datos from './lineas.json';
import { acumular, distancia, proyectar, tolerancia, VEL_BASE, type Estacion, type Punto, type Sentido } from './linea';

export const SENTIDOS: Sentido[] = datos.flatMap((l) => l.sentidos.map((s, i) => ({
  linea: l.id, sentido: i as 0 | 1, hacia: s.hacia, traza: s.traza as Punto[], acum: acumular(s.traza as Punto[]), estaciones: s.estaciones,
})));
export const sentido = (linea: number, s: 0 | 1) => SENTIDOS.find((x) => x.linea === linea && x.sentido === s)!;

export type Parada = { id: string; linea: number; nombre: string; lat: number; lon: number };
export const PARADAS: Parada[] = [];
for (const s of SENTIDOS) for (const e of s.estaciones) {
  const id = `${s.linea}|${e.nombre}`;
  if (!PARADAS.some((p) => p.id === id)) PARADAS.push({ id, linea: s.linea, nombre: e.nombre, lat: e.lat, lon: e.lon });
}
export const parada = (id: string) => PARADAS.find((p) => p.id === id);
const pt = (e: { lat: number; lon: number }): Punto => [e.lat, e.lon];
export const paradaCercana = (p: Punto) => PARADAS.map((q) => ({ q, d: distancia(p, pt(q)) })).reduce((a, b) => (b.d < a.d ? b : a));

export type Tramo = { linea: number; sentido: 0 | 1; sube: Estacion; baja: Estacion };
const CAMINAR = 250; // metros máximos entre paradas para cambiar de línea
const nodos = SENTIDOS.flatMap((s) => s.estaciones.map((e, k) => ({ s, e, k })));
const vecinos = nodos.map((n, i) => {
  const v: { j: number; costo: number }[] = [];
  if (n.k + 1 < n.s.estaciones.length) v.push({ j: i + 1, costo: n.s.estaciones[n.k + 1].metros - n.e.metros });
  nodos.forEach((m, j) => { const d = m.s === n.s ? Infinity : distancia(pt(n.e), pt(m.e)); if (d <= CAMINAR) v.push({ j, costo: 3000 + 4 * d }); });
  return v;
});

/** Mejor ruta en metros: cada cambio cuesta como 3 km de viaje y caminar cuesta 4 veces más. Null si no hay. */
export function planear(de: Parada, a: Parada): Tramo[] | null {
  const lejos = (e: Estacion, p: Parada) => distancia(pt(e), pt(p));
  const costo = nodos.map((n) => { const d = lejos(n.e, de); return d <= CAMINAR ? 4 * d : Infinity; });
  const previo = nodos.map(() => -1), listo = nodos.map(() => false);
  for (;;) {
    let i = -1;
    costo.forEach((c, j) => { if (!listo[j] && c < Infinity && (i < 0 || c < costo[i])) i = j; });
    if (i < 0) break;
    listo[i] = true;
    for (const { j, costo: c } of vecinos[i]) if (costo[i] + c < costo[j]) { costo[j] = costo[i] + c; previo[j] = i; }
  }
  let fin = -1, mejor = Infinity;
  nodos.forEach((n, i) => { const d = lejos(n.e, a); if (d <= CAMINAR && previo[i] >= 0 && costo[i] + 4 * d < mejor) { mejor = costo[i] + 4 * d; fin = i; } });
  if (fin < 0) return null;
  const camino = [fin];
  while (previo[camino[0]] >= 0) camino.unshift(previo[camino[0]]);
  const tramos: Tramo[] = [];
  for (const i of camino) {
    const n = nodos[i], t = tramos.at(-1);
    if (t && t.linea === n.s.linea && t.sentido === n.s.sentido) t.baja = n.e;
    else tramos.push({ linea: n.s.linea, sentido: n.s.sentido, sube: n.e, baja: n.e });
  }
  const viajes = tramos.filter((t) => t.sube !== t.baja);
  return viajes.length ? viajes : null;
}
export const caminata = (a: Tramo, b: Tramo) => distancia(pt(a.baja), pt(b.sube));

/** Segundos de viaje, con las caminatas pero sin las esperas. */
export const duracion = (r: Tramo[]) => r.reduce((x, t, i) => x + (t.baja.metros - t.sube.metros) / VEL_BASE + (i ? caminata(r[i - 1], t) / 1.2 : 0), 0);

/** Acomoda la ruta a donde estás. En tu destino la voltea; si no, sube en la parada cercana que más convenga. Null si no hay cambio útil. */
export function rutaDesde(p: Punto, de: Parada, a: Parada): [Parada, Parada] | null {
  const lejos = (q: Parada) => distancia(p, pt(q));
  if (lejos(a) < 400 && lejos(a) < lejos(de)) return [a, de];
  const cerca = PARADAS.filter((q) => q.id !== a.id && lejos(q) < 1500), min = Math.min(...cerca.map(lejos));
  let mejor: Parada | null = null, costo = Infinity;
  for (const q of cerca) {
    if (lejos(q) > min + 300) continue;
    const r = planear(q, a);
    if (!r) continue;
    const c = lejos(q) / 1.2 + duracion(r) + 300 * (r.length - 1);
    if (c < costo) { mejor = q; costo = c; }
  }
  return mejor && [mejor, a];
}

export type Candidata = { s: Sentido; metros: number; destino: Estacion; lejos: number };

/** Líneas que pasan por donde estás y que más adelante llegan a tu parada. Una por línea, la más pegada primero. */
export function detectar(p: Punto, precision: number | null, hasta: { lat: number; lon: number }): Candidata[] {
  const todas: Candidata[] = [];
  for (const s of SENTIDOS) for (const e of s.estaciones) {
    if (distancia(pt(e), pt(hasta)) > CAMINAR) continue;
    const q = proyectar(p, s.traza, s.acum, 0, e.metros);
    if (q.lejos <= tolerancia(precision) && e.metros - q.metros > 60) todas.push({ s, metros: q.metros, destino: e, lejos: q.lejos });
  }
  const paso = (c: Candidata) => c.destino.metros - c.metros + 4 * distancia(pt(c.destino), pt(hasta));
  return todas.sort((a, b) => paso(a) - paso(b)).filter((c, i, l) => l.findIndex((x) => x.s.linea === c.s.linea) === i).sort((a, b) => a.lejos - b.lejos);
}
