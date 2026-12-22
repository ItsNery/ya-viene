import test from 'node:test';
import assert from 'node:assert/strict';
import { decidir, distancia, proyectar, type Punto, type Sentido, type Viaje } from '../src/linea';
import { detectar, PARADAS, parada, planear, SENTIDOS, sentido } from '../src/red';
const en = (s: Sentido, m: number): Punto => {
  const i = Math.max(1, s.acum.findIndex((x) => x >= m)), t = (m - s.acum[i - 1]) / (s.acum[i] - s.acum[i - 1] || 1);
  return [0, 1].map((k) => s.traza[i - 1][k] + t * (s.traza[i][k] - s.traza[i - 1][k])) as Punto;
};
const viaje = (s: Sentido, de: number, a: number): Viaje => ({ id: 'x', linea: s.linea, sentido: s.sentido, destino: a, parada: '', max: de, hora: 0, fueraDesde: null });
test('datos: 4 líneas, dos sentidos que terminan donde dicen, paradas en orden y pegadas al trazo', () => {
  assert.equal(SENTIDOS.length, 8);
  for (const s of SENTIDOS) {
    const n = `L${s.linea} ${s.hacia}`, u = s.estaciones.at(-1)!;
    assert.ok(u.nombre.toLowerCase().includes(s.hacia.toLowerCase()), n + ' termina en ' + u.nombre);
    s.estaciones.forEach((e, i) => { assert.ok(!i || e.metros > s.estaciones[i - 1].metros + 100, n + e.nombre);
      assert.ok(distancia([e.lat, e.lon], en(s, Math.min(e.metros, s.acum.at(-1)!))) < 85, n + e.nombre); });
  }
});
test('cada sentido completo, con ruido de GPS: avanza en orden y se apaga al llegar', () => {
  for (const s of SENTIDOS) {
    const a = s.estaciones[0].metros, b = s.estaciones.at(-1)!.metros, v = viaje(s, a, b); let ult = a, fin = '';
    for (let m = a, k = 0; !fin && m <= s.acum.at(-1)!; m += 50, k++) {
      const p = en(s, m), r = k % 2 ? 1.2e-4 : -1.2e-4, d = decidir(v, { punto: [p[0] + r, p[1] + r], precision: 18, hora: k * 8000 }, s);
      assert.notEqual(d.tipo, 'ignorar', `L${s.linea} ${s.hacia} ${m}`);
      if (d.tipo === 'terminar') fin = d.motivo; else if (d.tipo === 'enviar') { assert.ok(Math.abs(d.metros - m) < 80, `L${s.linea} ${s.hacia} ${m} ${d.metros}`); ult = d.metros; }
    }
    assert.equal(fin, 'llegaste', `L${s.linea} ${s.hacia}`); assert.ok(b - ult < 300);
  }
});
test('en sentido contrario o por otra calle se apaga solo', () => {
  const s = sentido(1, 0), v = viaje(s, 9000, 15000); let fin = '';
  for (let k = 0; k < 90 && !fin; k++) { const d = decidir(v, { punto: en(s, 9000 - k * 50), precision: 15, hora: k * 8000 }, s); if (d.tipo === 'terminar') fin = d.motivo; }
  assert.equal(fin, 'saliste');
});
test('detecta línea y sentido desde cualquier parada hacia la última', () => {
  let dudas = 0, n = 0;
  for (const s of SENTIDOS) { const u = s.estaciones.at(-1)!;
    for (const e of s.estaciones.slice(0, -1)) { if (u.metros - e.metros < 150) continue; n++;
      const c = detectar(en(s, e.metros), 15, u); assert.ok(c.some((x) => x.s === s), `L${s.linea} ${s.hacia} ${e.nombre}`); if (c.length > 1) dudas++; } }
  console.log(`# preguntaría en ${dudas} de ${n}`);
});
test('no detecta nada lejos de la red', () => assert.equal(detectar([19.2, -98.4], 10, PARADAS[5]).length, 0));
test('planea directo, con transbordo, y no confunde los dos Niño Poblano', () => {
  const r = (a: string, b: string) => planear(parada(a)!, parada(b)!)?.map((t) => t.linea).join();
  assert.equal(r('1|18 Poniente', '1|Universidad Tecnológica'), '1'); assert.equal(r('1|18 Poniente', '3|C.U. BUAP'), '1,3'); assert.equal(r('1|Niño Poblano', '2|Niño Poblano'), '1,2');
  assert.equal(r('2|Olivos', '3|C.U. BUAP'), '2,1,3'); assert.equal(r('4|FINSA', '1|18 Poniente'), '4,1');
  let sin: Record<string, number> = {}, tot = 0; for (const a of PARADAS) for (const b of PARADAS) if (a !== b) { tot++; const p = planear(a, b); if (!p) { const k = a.linea + '-' + b.linea; sin[k] = (sin[k] ?? 0) + 1; } }
  console.log('# sin ruta', JSON.stringify(sin), 'de', tot); assert.ok(Object.values(sin).reduce((x, y) => x + y, 0) < 20);
});
