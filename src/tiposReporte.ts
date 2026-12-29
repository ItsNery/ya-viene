// Reportes desde la parada: un toque, sin texto libre, y se borran solos.
import { esAlimentadora, nombreRuta, RUTAS } from './alimentadoras';
import { distancia, tolerancia, type Punto } from './linea';
import { mismo, numero, SENTIDOS, type Tramo } from './red';

export const TIPOS = [
  { tipo: 'acaba', boton: 'Acaba de pasar', icono: 'camion', dice: 'Vieron pasar un camión' },
  { tipo: 'paso', boton: 'No se paró', icono: 'nopara', dice: 'Un camión pasó sin pararse' },
  { tipo: 'espera', boton: 'Mucho esperando', icono: 'espera', dice: 'Hay gente con mucho rato esperando' },
  { tipo: 'cerrada', boton: 'Cerrada o sin torniquete', icono: 'cerrada', dice: 'Estación cerrada o torniquete sin servicio' },
  { tipo: 'trafico', boton: 'Desvío o tráfico', icono: 'desvio', dice: 'Desvío o tráfico detenido' },
] as const;
export type Tipo = (typeof TIPOS)[number]['tipo'];
export type Reporte = { linea: number; sentido: 0 | 1; estacion: string; tipo: Tipo; personas: number; hace: number };
/** Los que duran horas se pueden confirmar o dar por terminados; los demás caducan en minutos. */
export const dura = (t: Tipo) => t === 'cerrada' || t === 'trafico';
export const icono = (t: Tipo) => TIPOS.find((x) => x.tipo === t)!.icono;
export const dice = (t: Tipo) => TIPOS.find((x) => x.tipo === t)!.dice;
/** Una parada de alimentadora es una esquina: no se cierra ni tiene torniquete. */
export const tiposDe = (linea: number) => TIPOS.filter((t) => t.tipo !== 'cerrada' || !esAlimentadora(linea));
export const cuantos = (r: Reporte) => `${r.personas === 1 ? '1 persona, sin confirmar' : `${r.personas} personas`}, hace ${Math.max(1, Math.round(r.hace / 60))} min`;

/** `clave` es como se llama en el servidor, si no es igual. */
export type Lugar = Pick<Reporte, 'linea' | 'sentido' | 'estacion'> & { hacia: string; clave?: string };
const CERCA = 250; // metros a la parada para poder reportar
/** Las paradas donde puedes reportar desde donde estás: la de tu viaje si estás ahí; si no, la más cercana, una por sentido. Vacía si ninguna queda cerca. */
export function dondeReportar(p: Punto, precision: number | null, tramo?: Tramo | null): { lugares: Lugar[]; cerca: string; metros: number } {
  // Donde termina un sentido no se espera camión.
  const todas = SENTIDOS.flatMap((s) => s.estaciones.slice(0, -1).map((e) => ({ s, e, d: distancia(p, [e.lat, e.lon]) }))).sort((x, y) => x.d - y.d), hasta = CERCA + tolerancia(precision);
  const mia = tramo && todas.find((x) => x.d <= hasta && mismo(x.s.linea, tramo.linea) && x.s.sentido === tramo.sentido && x.e.nombre === tramo.sube.nombre), una = mia ?? todas[0];
  const lugares: Lugar[] = [];
  // En la parte compartida de la Línea 3 siempre se guarda como 3, para que se sumen los de los dos servicios.
  for (const x of una.d > hasta ? [] : todas.filter((x) => x.e.nombre === una.e.nombre && numero(x.s.linea) === numero(una.s.linea) && (!mia || (x.s.sentido === mia.s.sentido && mismo(x.s.linea, mia.s.linea)))).sort((x, y) => x.s.linea - y.s.linea)) {
    const ya = lugares.find((l) => l.sentido === x.s.sentido && mismo(l.linea, x.s.linea));
    if (!ya) lugares.push({ linea: x.s.linea, sentido: x.s.sentido, estacion: x.e.nombre, hacia: x.s.hacia });
    else if (ya.hacia !== x.s.hacia) ya.hacia += ` o ${x.s.hacia}`;
  }
  return { lugares, cerca: una.e.nombre, metros: una.d };
}

const ESQUINA = 60; // una esquina es más chica que una estación
/** Las alimentadoras que paran donde estás, una por ruta y sentido, la más cercana primero. Si ya vas a tomar una de ahí, solo esa. */
export function alimentadorasAqui(p: Punto, precision: number | null, tramo?: Tramo | null): (Lugar & { titulo: string })[] {
  const hasta = ESQUINA + tolerancia(precision), r: (Lugar & { titulo: string; d: number })[] = [];
  for (const x of RUTAS) for (const s of x.sentidos) {
    const ds = s.estaciones.slice(0, -1).map((e) => distancia(p, [e.lat, e.lon])), mia = tramo?.linea === s.linea && tramo.sentido === s.sentido ? s.estaciones.indexOf(tramo.sube) : -1;
    const tuya = mia >= 0 && ds[mia] <= hasta, i = tuya ? mia : ds.indexOf(Math.min(...ds));
    if (ds[i] > hasta) continue;
    const l = { linea: s.linea, sentido: s.sentido, estacion: s.estaciones[i].nombre, clave: `Parada ${i + 1}`, hacia: s.hacia, titulo: `${nombreRuta(x)} hacia ${s.hacia}`, d: ds[i] };
    if (tuya) return [l];
    r.push(l);
  }
  return r.sort((a, b) => a.d - b.d);
}

/** Lo que reportan en una estación, y hacia dónde. Hacia CAPU y hacia Alpha se espera en el mismo andén: ahí el reporte es de los dos. */
export const enParada = (todos: Reporte[], p: { nombre: string; linea: number }) => todos.filter((r) => numero(r.linea) === p.linea && r.estacion === p.nombre).sort((x, y) => PESO.indexOf(x.tipo) - PESO.indexOf(y.tipo) || x.hace - y.hace)
  .map((r) => ({ r, hacia: [...new Set(SENTIDOS.filter((s) => mismo(s.linea, r.linea) && s.sentido === r.sentido && s.estaciones.slice(0, -1).some((e) => e.nombre === r.estacion)).map((s) => s.hacia))].join(' o ') }));

const PESO: Tipo[] = ['cerrada', 'trafico', 'paso', 'espera', 'acaba'];
/** Los que le importan a tu viaje: lo de tu parada, si cerraron donde bajas y el tráfico de tu línea en tu sentido. Primero lo que más te afecta. */
export const deTuViaje = (todos: Reporte[], tramos: Tramo[]) => todos.filter((r) => tramos.some((t, i) => numero(r.linea) === numero(t.linea)
  && ((mismo(r.linea, t.linea) && r.sentido === t.sentido && ((i === 0 && r.estacion === t.sube.nombre) || r.tipo === 'trafico')) || (r.tipo === 'cerrada' && [t.sube.nombre, t.baja.nombre].includes(r.estacion))))).sort((x, y) => PESO.indexOf(x.tipo) - PESO.indexOf(y.tipo) || y.personas - x.personas);
