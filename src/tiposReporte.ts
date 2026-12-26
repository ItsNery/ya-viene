// Reportes desde la parada: un toque, sin texto libre, y se borran solos.
import { numero, sentido, type Tramo } from './red';

export const TIPOS = [
  { tipo: 'acaba', boton: 'Acaba de pasar uno', dice: 'Vieron pasar un camión' },
  { tipo: 'paso', boton: 'Pasó y no se paró', dice: 'Un camión pasó sin pararse' },
  { tipo: 'espera', boton: 'Llevo mucho esperando', dice: 'Hay gente con mucho rato esperando' },
  { tipo: 'cerrada', boton: 'Está cerrada o no sirve el torniquete', dice: 'Estación cerrada o torniquete sin servicio' },
  { tipo: 'trafico', boton: 'Hay desvío o tráfico detenido', dice: 'Desvío o tráfico detenido' },
] as const;
export type Tipo = (typeof TIPOS)[number]['tipo'];
export type Reporte = { linea: number; sentido: 0 | 1; estacion: string; tipo: Tipo; personas: number; hace: number };
/** Los que duran horas se pueden confirmar o dar por terminados; los demás caducan en minutos. */
export const dura = (t: Tipo) => t === 'cerrada' || t === 'trafico';
export const dice = (t: Tipo) => TIPOS.find((x) => x.tipo === t)!.dice;
export const cuantos = (r: Reporte) => `${r.personas === 1 ? '1 persona, sin confirmar' : `${r.personas} personas`}, hace ${Math.max(1, Math.round(r.hace / 60))} min`;

/** Dónde se guarda un reporte. En el tramo compartido de la Línea 3 siempre es la 3, para que se sumen los de los dos servicios. */
export const lugarDe = (t: Tramo) => ({ linea: t.linea === 5 && sentido(3, t.sentido).estaciones.some((e) => e.nombre === t.sube.nombre) ? 3 : t.linea, sentido: t.sentido, estacion: t.sube.nombre });

const PESO: Tipo[] = ['cerrada', 'trafico', 'paso', 'espera', 'acaba'];
/** Los que le importan a tu viaje: lo de tu parada, si cerraron donde bajas y el tráfico de tu línea en tu sentido. Primero lo que más te afecta. */
export const deTuViaje = (todos: Reporte[], tramos: Tramo[]) => todos.filter((r) => tramos.some((t, i) => numero(r.linea) === numero(t.linea)
  && ((r.sentido === t.sentido && ((i === 0 && r.estacion === t.sube.nombre) || r.tipo === 'trafico')) || (r.tipo === 'cerrada' && [t.sube.nombre, t.baja.nombre].includes(r.estacion))))).sort((x, y) => PESO.indexOf(x.tipo) - PESO.indexOf(y.tipo) || y.personas - x.personas);
