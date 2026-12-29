// La red precargada: líneas, paradas, planeador y detección de línea.
import { alimentadora, esAlimentadora, nombreRuta } from './alimentadoras';
import datos from './lineas.json';
import { type Camion, acumular, distancia, indice, proyectar, segundosEntre, tolerancia, VEL_BASE, type Tiempos, type Estacion, type Punto, type Sentido } from './linea';

/** Cuándo el servicio Valsequillo-Alpha (5) se vuelve el ciclo Alpha-16 de Septiembre (6). Lo pone `fecha.ts`; sin fecha, el ciclo no corre. */
export const cicloDesde = () => (globalThis as { cicloDesde?: number }).cicloDesde ?? Infinity;
export const yaCiclo = () => Date.now() >= cicloDesde();
/** Se decide al abrir la app. */
export const CICLO = yaCiclo();
export const TODOS: Sentido[] = datos.flatMap((l) => l.sentidos.map((s, i) => ({
  linea: l.id, sentido: i as 0 | 1, hacia: s.hacia, traza: s.traza as Punto[], acum: acumular(s.traza as Punto[]), estaciones: s.estaciones,
})));
/** Los que corren hoy. */
export const SENTIDOS = TODOS.filter((s) => s.linea !== (CICLO ? 5 : 6));
/** También encuentra las alimentadoras y el servicio que no corre: puede haber un viaje empezado o gente con una versión anterior. */
export const sentido = (linea: number, s: 0 | 1) => (esAlimentadora(linea) ? alimentadora(linea)?.sentidos[s] : TODOS.find((x) => x.linea === linea && x.sentido === s))!;

/** El 5 y el 6 son los servicios a Alpha: para la gente son Línea 3. */
export const numero = (linea: number) => (linea === 5 || linea === 6 ? 3 : linea);
/** Como se le dice: "Línea 2", "A30", "Integradora 1". */
export const nombre = (linea: number) => (esAlimentadora(linea) ? nombreRuta(alimentadora(linea)!) : `Línea ${numero(linea)}`);
/** Si pasan por los mismos andenes hacia el mismo lado. El ciclo va aparte: sus camiones no son los de la 3. */
export const mismo = (a: number, b: number) => numero(a) === numero(b) && (a === 6) === (b === 6);
const CRISTAL = ([0, 1] as const).map((s) => [3, 5].map((l) => sentido(l, s).estaciones.find((e) => e.nombre === 'Cristal')!.metros));
/** En qué metro del otro servicio de la Línea 3 va un camión, mientras van por la misma calle. Null si ya no. */
export function enLinea(c: { linea: number; sentido: 0 | 1; metros: number }, linea: number): number | null {
  if (c.linea === linea) return c.metros;
  if (!mismo(c.linea, linea)) return null;
  const [de, a] = c.linea === 3 ? CRISTAL[c.sentido] : [...CRISTAL[c.sentido]].reverse();
  return (c.sentido ? c.metros >= de - 60 : c.metros <= de + 60) ? c.metros + a - de : null;
}
/** Hacia Valsequillo da igual de cuál servicio venga: si dos personas van en el mismo camión, se cuenta una vez. */
export function juntar(lista: Camion[]): Camion[] {
  const r = lista.filter((c) => c.linea !== 5).map((c) => ({ ...c }));
  for (const c of lista.filter((x) => x.linea === 5)) {
    const m = c.sentido || CICLO ? enLinea(c, 3) : null, o = m === null ? undefined : r.find((x) => x.linea === 3 && x.sentido === c.sentido && Math.abs(x.metros - m) <= 150);
    // Con el ciclo ya no hay servicio 5: si alguien lo manda desde una versión anterior, va en un camión de la 3.
    if (!o) { if (!CICLO) r.push(c); else if (m !== null) r.push({ ...c, linea: 3, metros: m }); continue; }
    o.personas += c.personas;
    if (c.hace < o.hace) { o.hace = c.hace; o.metros = m!; }
    o.reportes = { ...o.reportes };
    for (const k of Object.keys(c.reportes) as (keyof Camion['reportes'])[]) if (!o.reportes[k] || c.reportes[k]!.hace < o.reportes[k]!.hace) o.reportes[k] = c.reportes[k];
  }
  return r;
}

/** Horas en que corre cada línea troncal, según ruta.puebla.gob.mx (diciembre de 2026). */
export const HORARIO: Record<number, [number, number]> = { 1: [5, 23], 2: [4, 23], 3: [5, 23], 4: [5, 22], 5: [5, 23], 6: [5, 23] };
/** Velocidad supuesta mientras no haya viajes medidos. RUTA programa la Línea 4 completa en una hora: va por Periférico y es más rápida. Las alimentadoras no tienen carril propio. */
export const velBase = (linea: number) => (linea === 4 ? 31400 / 3600 : esAlimentadora(linea) ? 13 / 3.6 : VEL_BASE);
/** Puebla está siempre en UTC-6. */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "15 de enero", en la hora de Puebla. */
export const fecha = (ms: number) => { const d = new Date(ms - 6 * 3600000); return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`; };
export const hayServicio = (linea: number, ms: number) => { const h = new Date(ms - 6 * 3600000).getUTCHours(); return h >= HORARIO[linea][0] && h < HORARIO[linea][1]; };

/** Un renglón del mapa: la parada del sentido 0 y la del sentido 1. Casi siempre es la misma; si no, son pareja, una de cada lado. */
export type Renglon = [string | null, string | null];
const hechos: Record<number, Renglon[]> = {};
export const renglones = (linea: number) => (hechos[linea] ??= (() => {
  const ida = sentido(linea, 0).estaciones.map((e) => e.nombre), vuelta = sentido(linea, 1).estaciones.map((e) => e.nombre).reverse(), r: Renglon[] = [];
  let i = 0, j = 0;
  for (const n of [...ida.filter((x) => vuelta.includes(x)), null]) {
    const a = n === null ? ida.length : ida.indexOf(n), b = n === null ? vuelta.length : vuelta.indexOf(n);
    for (; i < a || j < b; i++, j++) r.push([i < a ? ida[i] : null, j < b ? vuelta[j] : null]);
    if (n !== null) r.push([n, n]);
    i = a + 1; j = b + 1;
  }
  return r;
})());
/** Renglón del mapa en que va un camión, con decimales. */
export function yEnMapa(c: { linea: number; sentido: 0 | 1; metros: number }, filas = renglones(c.linea)) {
  const est = sentido(c.linea, c.sentido).estaciones, x = indice(c.metros, est), i = Math.floor(x), f = filas.map((r) => r[c.sentido]);
  const a = f.indexOf(est[i].nombre), b = f.indexOf(est[Math.min(i + 1, est.length - 1)].nombre);
  return a + (x - i) * (b - a);
}

export type Recorte = { servicio: number; de: number; a: number; lejos: boolean };
/** Los renglones del mapa que le tocan a tu viaje: de `sube` a `baja`, y desde el camión si viene a 4 estaciones o menos. Sin `sube` ya vas arriba: empieza donde vas. */
export function recorte(servicio: number, s: 0 | 1, baja: string, sube?: string, camion?: number): Recorte {
  const f = renglones(servicio).map((r) => r[s]), fin = f.indexOf(baja), y = camion === undefined ? undefined : yEnMapa({ linea: servicio, sentido: s, metros: camion });
  const lugar = sube === undefined ? y ?? fin : f.indexOf(sube), lejos = sube !== undefined && y !== undefined && Math.abs(y - lugar) > 4;
  const desde = y === undefined || lejos ? lugar : s ? Math.max(y, lugar) : Math.min(y, lugar);
  return { servicio, de: Math.floor(Math.min(desde, fin)), a: Math.ceil(Math.max(desde, fin)), lejos };
}

export type Parada = { id: string; linea: number; nombre: string; lat: number; lon: number };
export const PARADAS: Parada[] = [];
for (const s of SENTIDOS) for (const e of s.estaciones) {
  const linea = numero(s.linea), id = `${linea}|${e.nombre}`;
  if (!PARADAS.some((p) => p.id === id)) PARADAS.push({ id, linea, nombre: e.nombre, lat: e.lat, lon: e.lon });
}
export const parada = (id: string) => PARADAS.find((p) => p.id === id);
const pt = (e: { lat: number; lon: number }): Punto => [e.lat, e.lon];
/** Metros a una parada, por el lado que quede más cerca: en la Línea 4 los dos andenes llegan a estar a 290 m. */
const andenes = new Map(PARADAS.map((q) => [q.id, SENTIDOS.filter((s) => numero(s.linea) === q.linea).flatMap((s) => s.estaciones.filter((e) => e.nombre === q.nombre).map(pt))]));
const hastaParada = (p: Punto, q: Parada) => Math.min(...(andenes.get(q.id) ?? [pt(q)]).map((x) => distancia(p, x)));
export const paradaCercana = (p: Punto) => PARADAS.map((q) => ({ q, d: hastaParada(p, q) })).reduce((a, b) => (b.d < a.d ? b : a));

export type Tramo = { linea: number; sentido: 0 | 1; sube: Estacion; baja: Estacion };
const CAMINAR = 300; // metros máximos entre paradas para cambiar de línea o de Diagonal
const nodos = SENTIDOS.flatMap((s) => s.estaciones.map((e, k) => ({ s, e, k })));
// En Camacho los andenes A y B son dos estaciones, con la avenida en medio. Del ciclo hacia Valsequillo se cambia en 16 de Septiembre, que es una sola.
const cruza = (n: (typeof nodos)[number], m: (typeof nodos)[number]) => n.s.linea === 6 && m.s.linea === 3 && m.s.sentido === 1 && n.e.nombre === 'C.C. Camacho Espíritu';
const vecinos = nodos.map((n, i) => {
  const v: { j: number; costo: number }[] = [];
  if (n.k + 1 < n.s.estaciones.length) v.push({ j: i + 1, costo: n.s.estaciones[n.k + 1].metros - n.e.metros });
  nodos.forEach((m, j) => { const d = m.s === n.s || cruza(n, m) ? Infinity : distancia(pt(n.e), pt(m.e)); if (d <= CAMINAR) v.push({ j, costo: 3000 + 4 * d }); });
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
  const directo = viajes.length === 1 && numero(viajes[0].linea) === de.linea && viajes[0].sube.nombre === de.nombre && viajes[0].baja.nombre === a.nombre;
  if (!directo && distancia(pt(de), pt(a)) <= CAMINAR) return null; // queda a unos pasos: mejor caminar
  return viajes.length ? viajes : null;
}
/** Todos los servicios que hacen ese tramo: en la parte compartida de la Línea 3 sirve cualquiera de los dos. */
export const sirven = (t: Tramo) => SENTIDOS.filter((s) => numero(s.linea) === numero(t.linea) && s.sentido === t.sentido).flatMap((s) => {
  const sube = s.estaciones.find((e) => e.nombre === t.sube.nombre), baja = s.estaciones.find((e) => e.nombre === t.baja.nombre);
  return sube && baja && sube.metros < baja.metros ? [{ s, sube }] : [];
});
export const rumbo = (t: Tramo) => [...new Set(sirven(t).map((x) => x.s.hacia))].join(' o ');
export const caminata = (a: Tramo, b: Tramo) => distancia(pt(a.baja), pt(b.sube));
/** Metros a pie entre la parada que elegiste y la estación donde sí para el camión en ese sentido. 0 si es la misma. */
export const aPie = (p: Pick<Parada, 'nombre' | 'lat' | 'lon'>, e: Estacion) => (p.nombre === e.nombre ? 0 : distancia(pt(p), pt(e)));

/** Segundos de viaje, con las caminatas pero sin las esperas. */
/** Tiempos medidos de todas las líneas, con la clave línea|sentido|tramo. */
export type Medidos = Record<string, number>;
export const medidosDe = (m: Medidos, linea: number, s: number): Tiempos => (t) => m[`${linea}|${s}|${t}`];
export const duracion = (r: Tramo[], m: Medidos = {}) => r.reduce((x, t, i) => x + segundosEntre(t.sube.metros, t.baja.metros, velBase(t.linea), medidosDe(m, t.linea, t.sentido)) + (i ? caminata(r[i - 1], t) / 1.2 : 0), 0);

/** Acomoda la ruta a donde estás. En tu destino la voltea; si no, sube en la parada cercana que más convenga. Null si no hay cambio útil. */
export function rutaDesde(p: Punto, de: Parada, a: Parada): [Parada, Parada] | null {
  const lejos = (q: Parada) => hastaParada(p, q);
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
  const una = todas.sort((a, b) => paso(a) - paso(b)).filter((c, i, l) => l.findIndex((x) => x.s.linea === c.s.linea) === i).sort((a, b) => a.lejos - b.lejos);
  // Pasando Cristal hacia Valsequillo los dos servicios ya son lo mismo: no hace falta preguntar.
  const tres = una.find((c) => c.s.linea === 3 && c.s.sentido === 1);
  return una.filter((c) => !(tres && c.s.linea === 5 && c.s.sentido === 1 && enLinea({ linea: 5, sentido: 1, metros: c.metros }, 3) !== null));
}
