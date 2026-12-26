// Geometría y decisiones. Sin dependencias de React Native, para poder probarlo.
export type Punto = [lat: number, lon: number];
export type Estacion = { nombre: string; lat: number; lon: number; metros: number };
export type Sentido = { linea: number; sentido: 0 | 1; hacia: string; traza: Punto[]; acum: number[]; estaciones: Estacion[] };
export type Camion = {
  id: string; linea: number; sentido: 0 | 1; metros: number; hace: number; personas: number; velocidad: number | null;
  reportes: Partial<Record<'lleno' | 'clima' | 'wifi', { valor: number; hace: number }>>;
};

const K = 111320, C = Math.cos((19.05 * Math.PI) / 180); // misma proyección que scripts/lineas.py
const xy = (p: Punto): Punto => [p[1] * K * C, p[0] * K];
export const distancia = (a: Punto, b: Punto) => { const p = xy(a), q = xy(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };

export function acumular(traza: Punto[]): number[] {
  const a = [0];
  for (let i = 1; i < traza.length; i++) a.push(a[i - 1] + distancia(traza[i - 1], traza[i]));
  return a;
}

/** Pega un punto del GPS al trazo, solo entre los metros `min` y `max`. */
export function proyectar(p: Punto, traza: Punto[], acum: number[], min = 0, max = Infinity) {
  let mejor = { metros: min, lejos: Infinity };
  const q = xy(p);
  for (let i = 1; i < traza.length; i++) {
    const l = acum[i] - acum[i - 1];
    if (!l || acum[i] < min || acum[i - 1] > max) continue;
    const a = xy(traza[i - 1]), b = xy(traza[i]);
    const dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
    const libre = (q[0] - a[0]) * dx + (q[1] - a[1]) * dy;
    const t = Math.min(l, max - acum[i - 1], Math.max(0, min - acum[i - 1], libre));
    const lejos = Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
    if (lejos < mejor.lejos) mejor = { metros: acum[i - 1] + t, lejos };
  }
  return mejor;
}

/** Coordenada a cierta distancia del inicio del trazo. */
export function puntoEn(s: Sentido, metros: number): Punto {
  const i = Math.max(1, s.acum.findIndex((x) => x >= metros)), a = s.traza[i - 1], b = s.traza[i];
  const t = (metros - s.acum[i - 1]) / (s.acum[i] - s.acum[i - 1] || 1);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

export const VEL_BASE = 17 / 3.6; // m/s, supuesto inicial con paradas; hay que medirlo en viajes reales

/** Segundos que se tarda en cada tramo de 250 m según viajes pasados, si se sabe. */
export type Tiempos = (tramo: number) => number | undefined;
const TRAMO = 250;
export function segundosEntre(de: number, a: number, v: number, tiempos?: Tiempos) {
  let seg = 0;
  for (let m = de; m < a;) {
    const t = Math.floor(m / TRAMO), fin = Math.min(a, (t + 1) * TRAMO), medido = tiempos?.(t);
    seg += medido ? (medido * (fin - m)) / TRAMO : (fin - m) / v;
    m = fin;
  }
  return seg;
}

/** Segundos para que el camión llegue a ese punto; null si ya pasó. */
export function llegada(c: Pick<Camion, 'metros' | 'hace' | 'velocidad'>, destino: number, tiempos?: Tiempos, base = VEL_BASE): number | null {
  const falta = destino - c.metros;
  if (falta < -60) return null;
  const v = Math.min(12, Math.max(2.5, c.velocidad ?? base));
  return Math.max(0, segundosEntre(c.metros, destino, v, tiempos) - c.hace);
}

export const minutos = (s: number) => (s < 60 ? 'Ya llega' : `${Math.round(s / 60)} min`);

export function masCercana(metros: number, est: Estacion[]) {
  return est.reduce((a, b) => (Math.abs(b.metros - metros) < Math.abs(a.metros - metros) ? b : a));
}

/** Estaciones que le quedan por delante para llegar a `hasta`, contándola. */
export const faltan = (metros: number, hasta: number, est: Estacion[]) => est.filter((e) => e.metros - metros > 60 && e.metros <= hasta).length;

/** En qué estación va, con decimales: 3.5 es a medio camino entre la cuarta y la quinta. */
export function indice(metros: number, est: Estacion[]) {
  const i = est.findIndex((e) => e.metros >= metros);
  if (i < 0) return est.length - 1;
  return i === 0 ? 0 : i - 1 + (metros - est[i - 1].metros) / (est[i].metros - est[i - 1].metros);
}

/** "Va en X" si está en la estación; "Va hacia X" si apenas viene. */
export function porDonde(metros: number, est: Estacion[]) {
  const e = est.find((x) => x.metros - metros >= -60) ?? est[est.length - 1];
  return `Va ${Math.abs(e.metros - metros) <= 60 ? 'en' : 'hacia'} ${e.nombre}`;
}

export type Viaje = {
  id: string; linea: number; sentido: 0 | 1; destino: number; parada: string;
  max: number; hora: number; // lo más lejos que ha llegado, y cuándo
  fueraDesde: number | null;
  avisa?: boolean; // dio permiso de notificaciones
  avisarA?: number; // cuántas estaciones antes se avisa; ausente si ya se avisó o no hay permiso
};
export type Lectura = { punto: Punto; precision: number | null; hora: number };
export type Decision = { tipo: 'enviar'; metros: number } | { tipo: 'ignorar' } | { tipo: 'terminar'; motivo: 'llegaste' | 'saliste' };

/** Dos estaciones antes; en viajes cortos, una. */
export const cuandoAvisar = (alSubir: number) => Math.max(1, Math.min(2, alSubir - 1));

export const tolerancia = (precision: number | null) => 80 + Math.min(precision ?? 0, 50);

/** Qué hacer con cada lectura del GPS. Modifica el viaje. */
export function decidir(v: Viaje, l: Lectura, s: Sentido): Decision {
  if ((l.precision ?? 0) > 100) return { tipo: 'ignorar' };
  // Solo busca cerca de donde iba: evita saltar a otra pasada del trazo y delata a quien va en sentido contrario.
  const tope = v.max + 300 + (Math.max(0, l.hora - v.hora) / 1000) * 20;
  const p = proyectar(l.punto, s.traza, s.acum, Math.max(0, v.max - 300), tope);
  if (p.lejos > tolerancia(l.precision)) {
    v.fueraDesde ??= l.hora;
    return l.hora - v.fueraDesde > 180000 ? { tipo: 'terminar', motivo: 'saliste' } : { tipo: 'ignorar' };
  }
  v.fueraDesde = null;
  if (p.metros > v.max) { v.max = p.metros; v.hora = l.hora; }
  // Dentro de las terminales el trazo se dobla, por eso también cuenta estar junto a la parada en línea recta.
  const falta = v.destino - p.metros;
  const llego = falta < 60 || (falta < 300 && distancia(l.punto, puntoEn(s, v.destino)) < 60);
  return llego ? { tipo: 'terminar', motivo: 'llegaste' } : { tipo: 'enviar', metros: p.metros };
}
