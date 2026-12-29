import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { TODOS } from '../src/red';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = readFileSync(new URL('../servidor/esquema.sql', import.meta.url), 'utf8');

async function abrir() {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated;'); await db.exec(sql);
  const q = async (x: string) => (await db.query<any>(x)).rows;
  const comparte = (n: number, m: number) => db.query('select public.compartir($1,1,0,$2)', [id(n), m]);
  const pasan = (s: number) => db.exec(`update public.viajes set visto = visto - interval '${s} s', avance_hora = avance_hora - interval '${s} s', cruce_hora = cruce_hora - interval '${s} s'; update privado.pasos set hora = hora - interval '${s} s'`);
  /** Un camión a 5 m/s, con lecturas cada 8 s. */
  const maneja = async (ns: number[], de: number, a: number) => { for (let m = de; m <= a; m += 40) { for (const n of ns) await comparte(n, m); await pasan(8); } };
  return { db, q, comparte, pasan, maneja };
}

test('promedios: tiempo por tramo, y nada que identifique el viaje', async () => {
  const { db, q, maneja } = await abrir();
  await maneja([1], 1000, 3400); await db.query('select public.bajar($1)', [id(1)]);
  const t = await q('select tramo, pasadas, segundos / nullif(pasadas, 0) as s, intervalos from privado.tramos where pasadas > 0 order by tramo');
  assert.deepEqual(t.map((x) => x.tramo), [5, 6, 7, 8, 9, 10, 11, 12], 'solo tramos completos');
  for (const x of t) { assert.ok(Math.abs(x.s - 50) < 2, `tramo ${x.tramo}: ${x.s}`); assert.equal(x.intervalos, 0); }
  assert.equal((await q('select * from public.viajes')).length, 0);
  assert.ok(!JSON.stringify([await q('select * from privado.tramos'), await q('select * from privado.conteos'), await q('select * from privado.pasos')]).includes(id(1)));
});

test('promedios: el siguiente camión cuenta, la gente del mismo no', async () => {
  const { q, pasan, maneja } = await abrir();
  await maneja([1, 2], 1000, 2600);
  assert.equal((await q('select coalesce(sum(intervalos), 0)::int as n from privado.tramos'))[0].n, 0, 'dos del mismo camión');
  await pasan(600); await maneja([3], 1000, 2600);
  const t = await q('select sum(intervalos)::int as intervalos, sum(entre) as entre from privado.tramos where tramo = 8');
  assert.equal(t[0].intervalos, 1); assert.ok(Math.abs(t[0].entre - 928) < 20, String(t[0].entre));
});

test('promedios: subidas y bajadas por estación, sin contar inventos ni huecos', async () => {
  const { db, q, comparte, pasan, maneja } = await abrir(), e = TODOS[0].estaciones;
  await maneja([1], e[2].metros + 50, e[4].metros - 50); await db.query('select public.bajar($1)', [id(1)]); await db.query('select public.bajar($1)', [id(1)]);
  const c = await q('select n.nombre, subidas, bajadas from privado.conteos c join privado.estaciones n using (linea, sentido, estacion) order by n.metros');
  assert.deepEqual(c.map((x) => [x.nombre, x.subidas, x.bajadas]), [[e[2].nombre, 1, 0], [e[4].nombre, 0, 1]]);
  await comparte(2, 5000); await db.query('select public.bajar($1)', [id(2)]);
  assert.equal((await q('select * from privado.conteos')).length, 2, 'quien no avanzó no cuenta');
  await db.exec('delete from privado.tramos'); await maneja([3], 8000, 8400); await pasan(400); await maneja([3], 10000, 10200);
  assert.deepEqual((await q('select tramo from privado.tramos where pasadas > 0')).map((x) => x.tramo).filter((x) => x >= 33 && x < 40), [], 'el hueco sin señal no inventa tiempos');
  await db.exec('set role anon'); for (const t of ['tramos', 'conteos', 'estaciones']) await assert.rejects(db.query(`select * from privado.${t}`));
});

test('tiempos: solo con 3 pasadas o más, y prefiere las de esta hora', async () => {
  const { db, q } = await abrir(), ver = () => q('select tramo, segundos from public.tiempos() order by tramo');
  const pon = (tramo: number, horas: number, n: number, seg: number) => db.exec(`insert into privado.tramos select date_trunc('month', h)::date, 1, 0, ${tramo}, case extract(isodow from h) when 6 then 1 when 7 then 2 else 0 end, mod(extract(hour from h)::int + ${horas}, 24), ${n}, ${n * seg}, 0, 0 from (select now() at time zone 'America/Mexico_City' as h) x`);
  await pon(1, 0, 2, 50); await pon(2, 12, 5, 90); await pon(3, 0, 3, 60); await pon(3, 12, 9, 30);
  await db.exec('set role anon');
  assert.deepEqual((await ver()).map((x) => [x.tramo, x.segundos]), [[2, 90], [3, 60]]);
});

test('el servidor tiene las mismas estaciones que la app', async () => {
  const { q } = await abrir(), f = await q('select linea, sentido, nombre, metros from privado.estaciones where linea < 1000 order by linea, sentido, estacion');
  assert.deepEqual(f.map((x) => [x.linea, x.sentido, x.nombre, x.metros]), TODOS.flatMap((s) => s.estaciones.map((e) => [s.linea, s.sentido, e.nombre, Math.round(e.metros)])));
});
