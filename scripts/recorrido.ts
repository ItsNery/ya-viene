// Hace un GPX para simular un viaje: npx tsx scripts/recorrido.ts "1|18 Poniente" "1|China Poblana" > viaje.gpx
import { cuandoAvisar, decidir, faltan, puntoEn, VEL_BASE, type Viaje } from '../src/linea';
import { detectar, parada, planear, sentido } from '../src/red';

const [de, a] = process.argv.slice(2).map((x) => parada(x));
const t = de && a && planear(de, a)?.[0];
if (!t) throw new Error('Usa dos paradas con el formato "línea|nombre", como aparecen en la app');
const s = sentido(t.linea, t.sentido), PASO = 5, INICIO = Date.UTC(2026, 0, 1), QUIETO = 30;
const puntos: string[] = [];
const c = detectar(puntoEn(s, t.sube.metros), 10, a).find((x) => x.s === s);
if (!c) throw new Error('La app no reconocería la línea ahí');
const v: Viaje = { id: 'x', linea: s.linea, sentido: s.sentido, destino: c.destino.metros, parada: c.destino.nombre, max: c.metros, hora: INICIO, fueraDesde: null };
const umbral = cuandoAvisar(faltan(c.metros, v.destino, s.estaciones));
let aviso = '', fin = '';
for (let seg = 0; seg <= QUIETO + (t.baja.metros - t.sube.metros) / VEL_BASE + 60; seg += PASO) {
  const m = Math.min(t.baja.metros, t.sube.metros + Math.max(0, seg - QUIETO) * VEL_BASE), p = puntoEn(s, m), hora = INICIO + seg * 1000;
  puntos.push(`<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}"><time>${new Date(hora).toISOString()}</time></trkpt>`);
  if (fin) continue;
  const d = decidir(v, { punto: p, precision: 10, hora }, s);
  if (d.tipo === 'terminar') fin = `${d.motivo} al minuto ${(seg / 60).toFixed(1)}`;
  else if (d.tipo === 'enviar' && !aviso && faltan(d.metros, v.destino, s.estaciones) <= umbral) aviso = `aviso al minuto ${(seg / 60).toFixed(1)}`;
}
console.log(`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="ya-viene" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Línea ${s.linea}: ${t.sube.nombre} a ${t.baja.nombre}</name><trkseg>\n${puntos.join('\n')}\n</trkseg></trk></gpx>`);
console.error(`Línea ${s.linea} hacia ${s.hacia}. Dura ${((puntos.length - 1) * PASO / 60).toFixed(1)} min. La app: ${aviso || 'sin aviso'}; ${fin || 'no terminó'}.`);
