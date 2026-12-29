import './ciclo'; // fija la fecha
import test from 'node:test';
import assert from 'node:assert/strict';
import { abordar, alimentadora, buscar, cercaDe, enEstacion, propone, rango, RUTAS, tambien } from '../src/alimentadoras';
import { distancia, proyectar, puntoEn, decidir, type Viaje } from '../src/linea';
import { nombre, parada, PARADAS, sentido, SENTIDOS } from '../src/red';
const ruta = (c: string) => RUTAS.find((r) => r.clave === c)!;

test('están las 36 y sus datos cuadran', () => {
  assert.equal(RUTAS.length, 36);
  assert.equal(new Set(RUTAS.map((r) => r.id)).size, 36);
  assert.ok(SENTIDOS.every((s) => s.linea < 1000), 'no se meten al planeador');
  for (const r of RUTAS) {
    assert.ok(r.id >= 1000 && r.id < 32768, 'cabe en el smallint del servidor');
    for (const c of r.conecta) assert.ok(parada(c), `${r.clave} conecta con ${c}`);
    for (const s of r.sentidos) {
      assert.equal(sentido(r.id, s.sentido), s);
      assert.ok(s.estaciones.length >= 4);
      s.estaciones.forEach((e, i) => {
        assert.ok(!/^Parada|undefined/.test(e.nombre), e.nombre);
        if (i) assert.ok(e.metros > s.estaciones[i - 1].metros, `${r.clave} ${e.nombre}`);
        assert.ok(e.metros <= s.acum.at(-1)! + 1);
        assert.ok(distancia([e.lat, e.lon], puntoEn(s, e.metros)) < 60, `${r.clave} hacia ${s.hacia}: ${e.nombre} queda lejos del trazo`);
      });
    }
  }
});

test('buscar: por número, colonia, estación y calle', () => {
  assert.equal(buscar('a30')[0].r.clave, 'A30');
  assert.equal(buscar('A 30')[0].r.clave, 'A30');
  assert.equal(buscar('castillotla')[0].r.clave, 'A28');
  assert.deepEqual(buscar('yucatan').slice(0, 3).map((x) => x.r.clave), ['A29', 'A30', 'A31']);
  assert.ok(buscar('16 de septiembre 109').every((x) => x.pasa));
  assert.deepEqual(buscar('zzz'), []);
  assert.equal(buscar(' ').length, 36);
});

test('conexiones: Yucatán tiene tres y las tres sirven para lo mismo', () => {
  assert.deepEqual(enEstacion('2|Yucatán').map((r) => r.clave), ['A29', 'A30', 'A31']);
  const s = ruta('A30').sentidos.find((x) => x.hacia === 'Yucatán')!, i = s.estaciones.findIndex((e) => e.nombre === '16 de Septiembre y 109 A Oriente');
  assert.ok(i >= 0);
  assert.deepEqual(tambien(s, s.estaciones[i], s.estaciones.at(-1)!).map((x) => alimentadora(x.s.linea)!.clave).sort(), ['A29', 'A31']);
});

test('propone el lado de la calle donde estás', () => {
  const r = ruta('A28');
  for (const s of r.sentidos) { const e = s.estaciones[5]; const x = propone(r, [e.lat, e.lon]); assert.equal(distancia([e.lat, e.lon], [r.sentidos[x.sentido].estaciones[x.sube].lat, r.sentidos[x.sentido].estaciones[x.sube].lon]) < 25, true); }
  assert.deepEqual(propone(r, null), { sentido: 0, sube: 0 });
  assert.deepEqual(propone(ruta('A301'), [19.4326, -99.1332]), { sentido: 0, sube: 0 }, 'desde otra ciudad no adivina');
  assert.equal(cercaDe([19.4, -99.1]).length, 0);
});

test('compartir: solo desde el recorrido, y termina al llegar', () => {
  for (const r of RUTAS) for (const s of r.sentidos) {
    const sube = s.estaciones[1], baja = s.estaciones.at(-1)!;
    assert.equal(abordar(s, sube, baja, { punto: [19.4, -99.1], precision: 10, hora: 0 }), null);
    const c = abordar(s, sube, baja, { punto: [sube.lat, sube.lon], precision: 10, hora: 0 })!;
    assert.ok(c && Math.abs(c.metros - sube.metros) < 320, `${r.clave} hacia ${s.hacia}: ${c?.metros} y era ${sube.metros}`);
    // El viaje completo a 20 km/h, una lectura cada 8 segundos.
    const v: Viaje = { id: 'x', linea: r.id, sentido: s.sentido, destino: baja.metros, parada: baja.nombre, max: c.metros, hora: 0, fueraDesde: null };
    let m = c.metros, hora = 0, fin = '';
    while (!fin && m < s.acum.at(-1)!) {
      m = Math.min(m + 44, s.acum.at(-1)!); hora += 8000;
      const d = decidir(v, { punto: puntoEn(s, m), precision: 10, hora }, s);
      if (d.tipo === 'terminar') { fin = d.motivo; break; }
      assert.equal(d.tipo, 'enviar');
    }
    assert.equal(fin || 'llegaste', 'llegaste');
    assert.ok(baja.metros - m < 400, `${r.clave} hacia ${s.hacia}: terminó a ${Math.round(baja.metros - m)} m`);
  }
});

test('nombres y tiempos', () => {
  assert.equal(nombre(ruta('A30').id), 'A30'); assert.equal(nombre(ruta('I2A').id), 'Integradora 2A'); assert.equal(nombre(6), 'Línea 3');
  assert.equal(rango(30), 'Ya llega'); assert.equal(rango(600), '8 a 14 min'); assert.equal(rango(65), '1 a 2 min');
  assert.ok(PARADAS.every((p) => p.linea <= 4));
});

test('en las terminales propone el que sale, no el que llega', () => {
  for (const r of RUTAS) if (r.sentidos.length > 1) for (const s of r.sentidos) {
    const e = s.estaciones.at(-1)!, x = propone(r, [e.lat, e.lon]), o = r.sentidos[1 - s.sentido], ini = o.estaciones[0];
    if (distancia([e.lat, e.lon], [ini.lat, ini.lon]) < 300) assert.ok(x.sube === 0 || r.sentidos[x.sentido].estaciones.length - 1 - x.sube > 3, `${r.clave} en ${e.nombre}`);
  }
});
