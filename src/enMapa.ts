// Qué se tocó en el mapa y qué se dice de eso. Sin dependencias de React Native, para poder probarlo.
import { distancia, llegada, puntoEn, type Camion, type Punto, type Sentido } from './linea';
import { ANDENES, type Anden } from './mapaEstilo';
import { medidosDe, numero, parada, sentido, SENTIDOS, velBase, type Medidos, type Parada } from './red';

export type EnVivo = { lista: Camion[]; viejo: number; medidos: Medidos };
/** Los camiones que todavía no pasan por esa parada, el primero en llegar primero. */
export function vienen(s: Sentido, sube: number, { lista, viejo, medidos }: EnVivo) {
  const meta = s.estaciones[sube].metros;
  return (viejo > 90 ? [] : lista.filter((c) => c.linea === s.linea && c.sentido === s.sentido))
    .map((c) => ({ c, seg: llegada({ ...c, hace: c.hace + viejo }, meta, medidosDe(medidos, s.linea, s.sentido), velBase(s.linea)) }))
    .filter((x): x is { c: Camion; seg: number } => x.seg !== null).sort((x, y) => x.seg - y.seg);
}

export const dondeVa = (c: Camion): Punto => puntoEn(sentido(c.linea, c.sentido), c.metros);
export type Toque = { anden: Anden } | { camion: string };
const ALCANCE = 26; // qué tan lejos del dedo se busca, en puntos de pantalla
/** Lo que está más cerca del dedo. Un camión parado en la estación gana, si le atinas a él. */
export function tocado(p: Punto, zoom: number, lista: Camion[]): Toque | null {
  const mide = (40075017 * Math.cos((p[0] * Math.PI) / 180)) / (512 * 2 ** zoom); // metros por punto de pantalla
  const hay: { t: Toque; d: number }[] = [
    ...lista.map((c) => ({ t: { camion: c.id }, d: distancia(p, dondeVa(c)) / mide - 6 })),
    ...ANDENES.map((anden) => ({ t: { anden }, d: distancia(p, [anden.lat, anden.lon]) / mide })),
  ];
  const x = hay.reduce((a, b) => (b.d < a.d ? b : a));
  return x.d <= ALCANCE ? x.t : null;
}

/** Hacia dónde salen los camiones de esa estación y en cuánto llega el primero, si alguien lo comparte. */
export function salen(p: Parada, vivo: EnVivo): { hacia: string; seg: number | null }[] {
  const r: { hacia: string; seg: number | null }[] = [];
  for (const s of SENTIDOS) {
    const i = numero(s.linea) === p.linea ? s.estaciones.findIndex((e) => e.nombre === p.nombre) : -1;
    if (i < 0 || i === s.estaciones.length - 1) continue; // donde termina ya nadie se sube
    const seg = vienen(s, i, vivo)[0]?.seg ?? null, ya = r.find((x) => x.hacia === s.hacia);
    if (!ya) r.push({ hacia: s.hacia, seg }); else if (seg !== null) ya.seg = Math.min(seg, ya.seg ?? Infinity);
  }
  return r;
}

/** A qué otras líneas se cambia caminando, y en qué estación: la más cercana de cada una. */
export function junto(p: Parada): { p: Parada; d: number }[] {
  const mias = ANDENES.filter((a) => a.id === p.id), r = new Map<string, number>();
  for (const a of ANDENES) {
    const d = a.linea === p.linea ? Infinity : Math.min(...mias.map((m) => distancia([m.lat, m.lon], [a.lat, a.lon])));
    if (d <= 300) r.set(a.id, Math.min(d, r.get(a.id) ?? Infinity));
  }
  return [...r].map(([id, d]) => ({ p: parada(id)!, d })).sort((a, b) => a.d - b.d).filter((x, i, l) => l.findIndex((y) => y.p.linea === x.p.linea) === i);
}
