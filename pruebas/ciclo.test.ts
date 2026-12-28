import './ciclo';
import test from 'node:test';
import assert from 'node:assert/strict';
import { decidir, distancia, puntoEn, type Sentido, type Viaje } from '../src/linea';
import { CICLO, detectar, juntar, parada, PARADAS, planear, recorte, renglones, rumbo, SENTIDOS, sentido, sirven, yEnMapa } from '../src/red';
import { deTuViaje, dondeReportar, type Reporte } from '../src/tiposReporte';
const r = (a: string, b: string) => planear(parada(a)!, parada(b)!)!, dice = (a: string, b: string) => r(a, b).map((t) => `${t.linea}/${t.sentido} ${t.sube.nombre}>${t.baja.nombre}`);
const e = (s: Sentido, n: string) => s.estaciones.find((x) => x.nombre === n)!;
test('ciclo: desde el 30 de diciembre reemplaza al Valsequillo-Alpha, con las mismas paradas para elegir', () => {
  assert.equal(CICLO, true); assert.deepEqual([...new Set(SENTIDOS.map((s) => s.linea))], [1, 2, 3, 4, 6]);
  assert.ok(sentido(5, 0), 'un viaje empezado antes se puede terminar');
  assert.ok(parada('3|Alpha') && parada('3|Prados Agua Azul') && PARADAS.every((p) => p.linea < 5));
  for (const s of SENTIDOS.filter((x) => x.linea === 6)) { assert.equal(s.estaciones.at(-1)!.nombre, s.hacia); for (const x of s.estaciones) assert.ok(distancia([x.lat, x.lon], puntoEn(s, x.metros)) < 30, x.nombre); }
});
test('ciclo: transbordos', () => {
  assert.deepEqual(dice('3|Las Torres', '3|Alpha'), ['3/0 Las Torres>16 de Septiembre', '6/1 16 de Septiembre>Alpha']);
  assert.deepEqual(dice('3|Alpha', '3|Las Torres'), ['6/0 Alpha>16 de Septiembre', '3/1 16 de Septiembre>Las Torres'], 'sin cruzar la avenida en Camacho');
  assert.deepEqual(dice('3|C.C. Camacho Espíritu', '3|Las Torres'), ['3/1 C.C. Camacho Espíritu>Las Torres']); assert.deepEqual(dice('3|Alpha', '3|C.C. Camacho Espíritu'), ['6/0 Alpha>C.C. Camacho Espíritu']);
  for (const a of PARADAS) for (const b of PARADAS) if (a !== b) planear(a, b)?.forEach((t, i, l) => assert.ok(!(i && l[i - 1].linea === 6 && l[i - 1].baja.nombre.includes('Camacho') && t.sentido === 1), a.id + b.id));
  assert.deepEqual(dice('3|Analco', '3|Alpha'), ['3/1 Analco>16 de Septiembre', '6/1 16 de Septiembre>Alpha']);
  assert.equal(r('2|Olivos', '3|Analco').map((t) => t.linea).join(), '2,6,3');
  const c = r('3|C.C. Camacho Espíritu', '3|16 de Septiembre')[0]; assert.deepEqual(sirven(c).map((x) => x.s.linea), [3, 6]); assert.equal(rumbo(c), 'CAPU o 16 de Septiembre');
  for (const a of PARADAS.filter((p) => p.linea === 3)) for (const b of PARADAS.filter((p) => p.linea === 3)) if (a !== b) assert.ok(planear(a, b), a.id + b.id);
});
test('ciclo: detecta el servicio y se apaga al llegar, con ruido de GPS', () => {
  for (const s of SENTIDOS.filter((x) => x.linea === 6)) for (const [i, de] of s.estaciones.slice(0, -1).entries()) for (const a of s.estaciones.slice(i + 1)) {
    const c = detectar(puntoEn(s, de.metros + 90), 15, a); assert.ok(c.some((x) => x.s === s), `${de.nombre} ${a.nombre}`); if (a.nombre === 'Alpha' || de.nombre === 'Alpha') assert.ok(!c.some((x) => x.s.linea === 3));
    for (const ruido of [0, 1.2e-4]) { const v: Viaje = { id: 'x', linea: 6, sentido: s.sentido, destino: a.metros, parada: '', max: de.metros, hora: 0, fueraDesde: null }; let fin = '', m = de.metros;
      for (let k = 0; !fin && m <= s.acum.at(-1)!; m += 35, k++) { const p = puntoEn(s, m), z = k % 2 ? ruido : -ruido, d = decidir(v, { punto: [p[0] + z, p[1] + z], precision: 18, hora: k * 8000 }, s); if (d.tipo === 'terminar') fin = d.motivo; }
      assert.equal(fin, 'llegaste', `${s.hacia} ${de.nombre} ${a.nombre}`); assert.ok(Math.abs(a.metros - m) < 160, `${s.hacia} ${de.nombre} ${a.nombre} ${m} ${a.metros}`); }
  }
});
test('ciclo: mapa, y camiones de versiones anteriores', () => {
  assert.deepEqual(renglones(6), [['Alpha', 'Alpha'], ['Prados Agua Azul', 'Prados Agua Azul'], ['C.C. Camacho Espíritu', null], ['16 de Septiembre', '16 de Septiembre']]);
  for (const s of [0, 1] as const) { let y = s ? 4 : -1; for (let m = 0; m <= sentido(6, s).acum.at(-1)!; m += 20) { const z = yEnMapa({ linea: 6, sentido: s, metros: m }); assert.ok(s ? z <= y : z >= y); y = z; } }
  assert.deepEqual([recorte(6, 1, 'Alpha', '16 de Septiembre').de, recorte(6, 1, 'Alpha', '16 de Septiembre').a], [0, 3]);
  const c = (linea: number, s: 0 | 1, metros: number) => ({ id: `${linea}${s}${metros}`, linea, sentido: s, metros, hace: 1, personas: 1, velocidad: null, reportes: {} });
  assert.deepEqual(juntar([c(5, 0, 3000), c(5, 0, 7000), c(6, 0, 500), c(3, 0, 3050)]).map((x) => [x.linea, x.personas]), [[6, 1], [3, 2]]);
  assert.deepEqual(juntar([c(5, 1, 3000)]).map((x) => x.linea), [3]);
});
test('ciclo: sus reportes no se revuelven con los de la 3', () => {
  const p = parada('3|16 de Septiembre')!, ve = (t: Parameters<typeof dondeReportar>[2]) => dondeReportar([p.lat, p.lon], 10, t).lugares.map((l) => [l.linea, l.sentido, l.hacia]);
  assert.deepEqual(ve(null), [[3, 0, 'CAPU'], [3, 1, 'Valsequillo'], [6, 1, 'Alpha']]);
  const alpha = r('3|16 de Septiembre', '3|Alpha'), sur = r('3|16 de Septiembre', '3|Las Torres'); assert.deepEqual(ve(alpha[0]), [[6, 1, 'Alpha']]); assert.deepEqual(ve(sur[0]), [[3, 1, 'Valsequillo']]);
  const x = (linea: number, tipo: Reporte['tipo']): Reporte => ({ linea, sentido: 1, estacion: p.nombre, tipo, personas: 1, hace: 9 });
  assert.equal(deTuViaje([x(6, 'paso')], alpha).length, 1); assert.equal(deTuViaje([x(6, 'paso')], sur).length, 0); assert.equal(deTuViaje([x(3, 'paso')], alpha).length, 0); assert.equal(deTuViaje([x(3, 'cerrada')], alpha).length, 1);
  assert.ok(e(sentido(6, 0), 'Alpha'));
});
