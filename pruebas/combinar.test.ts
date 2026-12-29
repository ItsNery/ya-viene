import './ciclo'; // fija la fecha
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { abordar, esAlimentadora, RUTAS } from '../src/alimentadoras';
import { acomoda, ALIM, buscarEsquinas, cercana, combinar, dondeQuedaste, ESQUINAS, lugar, opciones, tarda } from '../src/combinar';
import { distancia, type Punto } from '../src/linea';
import { nombre, parada, PARADAS, planear, type Tramo } from '../src/red';
import { alimentadorasAqui, deTuViaje, dondeReportar, tiposDe, type Reporte } from '../src/tiposReporte';

const casa: Punto = [18.98083, -98.2341], centro: Punto = [19.0466, -98.2079], pt = (e: { lat: number; lon: number }): Punto => [e.lat, e.lon];
const dice = (t: Tramo[] | null) => t?.map((x) => nombre(x.linea));

test('combinar: la alimentadora directa le gana a cuatro camiones', () => {
  const y = parada('2|Yucatán')!, t = combinar(casa, y)!;
  assert.equal(t.length, 1); assert.ok(['A29', 'A30', 'A31'].includes(nombre(t[0].linea))); assert.equal(t[0].baja.nombre, 'Yucatán');
  assert.ok(opciones(t[0]).length >= 2, 'también sirven las otras'); assert.match(tarda(t), /^\d+ a \d+ min$/);
  assert.deepEqual(dice(combinar(pt(parada('1|Niño Poblano')!), parada('2|Torrecillas')!, 300)), ['A36']);
});
test('combinar: no estorba donde las líneas bastan', () => {
  for (const [a, b] of [['1|18 Poniente', '1|Universidad Tecnológica'], ['2|Diagonal Poniente', '2|Terminal Margaritas'], ['3|Terminal CAPU', '3|Terminal Valsequillo'], ['2|Paseo Bravo', '1|Constitución']]) {
    assert.ok(planear(parada(a)!, parada(b)!)); assert.equal(combinar(pt(parada(a)!), parada(b)!, 300), null, `${a} > ${b}`);
  }
  assert.equal(combinar([19.43, -99.13], parada('2|Yucatán')!), null, 'lejos de Puebla'); assert.equal(combinar(pt(parada('2|Yucatán')!), parada('2|Yucatán')!), null);
});
test('combinar: a cualquier esquina se llega desde el centro, y el plan tiene sentido', () => {
  let sin = 0;
  ESQUINAS.filter((_, i) => i % 3 === 0).forEach((e) => {
    const t = combinar(centro, e);
    if (!t) { if (distancia(centro, pt(e)) > 300) sin++; return; }
    t.forEach((x, i) => {
      assert.ok(x.baja.metros > x.sube.metros, `${e.nombre}: ${nombre(x.linea)}`);
      if (i) assert.ok(distancia(pt(t[i - 1].baja), pt(x.sube)) <= 310);
      const o = opciones(x); assert.ok(o.length && o.every((y) => y.baja && y.baja.metros > y.sube.metros), 'las opciones van hacia adelante');
      if (esAlimentadora(x.linea)) assert.ok(abordar(o[0].s, x.sube, x.baja, { punto: pt(x.sube), precision: 10, hora: 0 }), `${nombre(x.linea)} en ${x.sube.nombre}`);
    });
    assert.ok(distancia(pt(t.at(-1)!.baja), pt(e)) <= 500);
  });
  assert.ok(sin <= 4, `${sin} sin llegada`); // donde una ruta empieza no se baja nadie; de esas, unas cuantas no tienen otra cerca
});
test('esquinas: se buscan por colonia o calle, y no repiten estaciones', () => {
  assert.equal(new Set(ESQUINAS.map((e) => e.id)).size, ESQUINAS.length); assert.ok(ESQUINAS.every((e) => lugar(e.id) === e && e.linea === ALIM));
  assert.ok(!ESQUINAS.some((e) => PARADAS.some((p) => p.nombre === e.nombre && distancia(pt(p), pt(e)) < 500)));
  assert.equal(buscarEsquinas('castillotla')[0].titulo, 'Castillotla'); assert.match(buscarEsquinas('los heroes')[0].detalle, /terminan la A32 y la A302/);
  assert.deepEqual(buscarEsquinas('zz'), []); assert.deepEqual(buscarEsquinas('no existe esto'), []); assert.ok(buscarEsquinas('sur').length <= 80);
  assert.equal(lugar('2|Yucatán')?.nombre, 'Yucatán'); assert.equal(lugar('a|Prol. 14 Sur y 115 C Oriente|0.000,0.000')?.nombre, 'Prol. 14 Sur y 115 C Oriente', 'si se movió, por nombre'); assert.equal(lugar('a|nada|1,2'), undefined);
});
test('acomoda: sirve aunque ninguna estación quede cerca', () => {
  const lejos = ESQUINAS.find((e) => cercana(pt(e)).q.linea === ALIM && combinar(pt(e), parada('2|Paseo Bravo')!))!, r = acomoda(pt(lejos), parada('1|18 Poniente')!, parada('2|Paseo Bravo')!)!;
  assert.equal(r[0].linea, ALIM); assert.equal(r[1].id, '2|Paseo Bravo');
  assert.deepEqual(acomoda(pt(lejos), parada('2|Paseo Bravo')!, lejos)?.map((x) => x.id), ['a', '2'].map((x) => (x === 'a' ? lejos.id : '2|Paseo Bravo')), 'en tu destino la voltea');
  assert.equal(acomoda([19.43, -99.13], parada('1|18 Poniente')!, parada('2|Paseo Bravo')!), null);
  for (const e of ESQUINAS) assert.ok(dondeQuedaste(pt(e)));
});
test('reportes desde una alimentadora: la tuya, o las que paran ahí', () => {
  const t = combinar(casa, parada('2|Yucatán')!)![0], p = pt(t.sube);
  const mia = alimentadorasAqui(p, 10, t); assert.equal(mia.length, 1); assert.equal(mia[0].linea, t.linea); assert.match(mia[0].clave!, /^Parada \d+$/);
  const todas = alimentadorasAqui(p, 10); assert.ok(todas.length > 2); assert.equal(new Set(todas.map((x) => `${x.linea}|${x.sentido}`)).size, todas.length);
  assert.deepEqual(alimentadorasAqui([19.43, -99.13], 10, t), []);
  assert.ok(!tiposDe(t.linea).some((x) => x.tipo === 'cerrada')); assert.equal(tiposDe(2).length, 5);
  assert.ok(dondeReportar(pt(parada('2|Yucatán')!), 10).lugares.length && alimentadorasAqui(pt(parada('2|Yucatán')!), 10).length, 'en Yucatán se puede de las dos');
  const r: Reporte = { linea: t.linea, sentido: t.sentido, estacion: t.sube.nombre, tipo: 'espera', personas: 1, hace: 60 };
  assert.equal(deTuViaje([r, { ...r, sentido: t.sentido ? 0 : 1 }, { ...r, estacion: 'Otra' }], [t]).length, 1);
});
test('servidor: reportes, correcciones y aviso', async () => {
  const db = new PGlite(); await db.exec('create role anon; create role authenticated;'); await db.exec(readFileSync(new URL('../servidor/esquema.sql', import.meta.url), 'utf8')); await db.exec('set role anon');
  const t = combinar(casa, parada('2|Yucatán')!)![0], l = alimentadorasAqui(pt(t.sube), 10, t)[0];
  await db.query('select public.reportar_parada($1,$2,$3,$4,$5,true)', ['00000000-0000-4000-8000-000000000001', l.linea, l.sentido, l.clave, 'espera']);
  assert.equal((await db.query<any>('select * from public.reportes_parada()')).rows[0].estacion, l.clave);
  const c = (n: number, tipo: string, linea = t.linea, s: number = t.sentido) => db.query('select public.corregir($1,$2,$3,$4)', [linea, s, n, tipo]);
  await c(0, 'domingo'); await c(0, 'domingo'); await c(3, 'nombre');
  for (const x of [c(3, 'domingo'), c(0, 'nombre'), c(900, 'parada'), c(0, 'recorrido', 2), c(0, 'groseria'), c(0, 'domingo', 9030, 1), c(null as any, 'nombre')]) await assert.rejects(x);
  await assert.rejects(db.query('select * from privado.correcciones')); await assert.rejects(db.query('select * from privado.aviso'));
  for (let i = 0; i < 17; i++) await c(0, 'recorrido'); await assert.rejects(c(0, 'recorrido'), /Demasiadas/);
  const aviso = async () => (await db.query<any>('select public.aviso_app() a')).rows[0].a;
  assert.equal(await aviso(), null);
  await db.exec("reset role; insert into privado.aviso (titulo, texto, hasta) values ('Viejo', 'x', now() - interval '1 day'), ('Nuevo', 'y', now() + interval '1 day')");
  assert.deepEqual((await db.query<any>('select parada, tipo, veces from privado.correcciones order by veces, tipo')).rows, [{ parada: 3, tipo: 'nombre', veces: 1 }, { parada: 0, tipo: 'domingo', veces: 2 }, { parada: 0, tipo: 'recorrido', veces: 17 }]);
  await db.exec('set role anon'); assert.equal((await aviso()).titulo, 'Nuevo');
});
