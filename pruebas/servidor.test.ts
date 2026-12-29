import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { RUTAS } from '../src/alimentadoras';
import { TODOS } from '../src/red';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = readFileSync(new URL('../servidor/esquema.sql', import.meta.url), 'utf8');
async function abrir() {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated;');
  await db.exec(sql); await db.exec(sql);
  const dueno = async (q: string) => { await db.exec('reset role'); await db.exec(q); await db.exec('set role anon'); };
  await db.exec('set role anon');
  const comparte = (n: number, s: number, m: number, l = 1) => db.query('select public.compartir($1,$2,$3,$4)', [id(n), l, s, m]);
  const pasan = (seg: number) => dueno(`update public.viajes set visto = visto - interval '${seg} seconds', inicio = inicio - interval '${seg} seconds', avance_hora = avance_hora - interval '${seg} seconds'; update privado.intentos set hora = hora - interval '${seg} seconds'`);
  const ver = async () => (await db.query<any>('select * from public.camiones() order by linea, sentido, metros')).rows;
  const desde = (ip: string) => db.query("select set_config('request.headers', $1, false)", [JSON.stringify({ 'cf-connecting-ip': ip })]);
  return { db, dueno, comparte, pasan, ver, desde };
}

test('servidor: agrupa, reporta, caduca y protege', async () => {
  const { db, dueno, comparte, pasan, ver } = await abrir();
  const todos = [[1, 1, 1000, 1], [2, 1, 1100, 1], [3, 1, 3000, 1], [4, 0, 1050, 1], [5, 1, 1050, 3]];
  for (const [n, s, m, l] of todos) await comparte(n, s, m - 100, l);
  await pasan(10);
  for (const [n, s, m, l] of todos) await comparte(n, s, m, l);
  await db.query('select public.reportar($1,$2,$3)', [id(1), 'lleno', 2]);
  let c = await ver();
  assert.deepEqual(c.map((x) => [x.sentido, x.personas]), [[0, 1], [1, 2], [1, 1], [1, 1]]);
  assert.equal(c[1].reportes.lleno.valor, 2); assert.equal(c[1].velocidad, null);
  assert.ok(!JSON.stringify(c).includes(id(1)), 'no filtra el id del viaje');
  await assert.rejects(db.query('select * from public.viajes'));
  await assert.rejects(comparte(9, 5, 10));
  await dueno("update public.reportes set hora = now() - interval '11 minutes'; update public.viajes set inicio = now() - interval '200 seconds', metros_inicio = 2000 where metros = 3000");
  c = await ver();
  assert.deepEqual(c[1].reportes, {}); assert.ok(Math.abs(c[2].velocidad - 5) < 0.1);
  await db.query('select public.bajar($1)', [id(3)]);
  await dueno("update public.viajes set visto = now() - interval '2 minutes' where sentido = 0 or linea = 3");
  assert.equal((await ver()).length, 1);
});

test('límites: movimiento creíble, camiones quietos y posiciones imposibles', async () => {
  const { db, comparte, pasan, ver } = await abrir();
  await comparte(1, 0, 1000);
  assert.equal((await ver()).length, 0, 'un solo envío no pone un camión');
  await pasan(8); await comparte(1, 0, 1060);
  assert.equal((await ver()).length, 0);
  await pasan(8); await comparte(1, 0, 1120);
  assert.equal((await ver()).length, 1);
  await pasan(8); await assert.rejects(comparte(1, 0, 9000), /salto/);
  await assert.rejects(comparte(1, 0, 100), /salto/);
  await assert.rejects(comparte(1, 1, 1130), /cambia de línea/);
  await pasan(300); await comparte(1, 0, 4000); // cinco minutos sin señal
  assert.equal((await ver())[0].metros, 4000);
  for (let i = 0; i < 11; i++) { await pasan(60); await comparte(1, 0, 4010); }
  assert.equal((await ver()).length, 0, 'quieto más de 10 minutos ya no se muestra');
  await comparte(1, 0, 4010); await pasan(8); await comparte(1, 0, 4150);
  assert.equal((await ver()).length, 1, 'vuelve si se mueve');
  await assert.rejects(comparte(2, 0, 18300), /no existe/); await assert.rejects(comparte(2, 0, NaN)); await assert.rejects(comparte(2, 0, 10, 7));
  await assert.rejects(db.query('select public.reportar($1,$2,$3)', [id(77), 'lleno', 1]), /Solo opina/);
  await db.query('select public.reportar($1,$2,$3)', [id(1), 'wifi', 2]); // ni hay wifi
  await assert.rejects(db.query('select public.reportar($1,$2,$3)', [id(1), 'wifi', 3]));
});

test('límites: tope de viajes nuevos por conexión', async () => {
  const { db, dueno, comparte, pasan, desde } = await abrir();
  await desde('200.1.2.3');
  for (let i = 0; i < 40; i++) await comparte(i, 0, 500);
  await assert.rejects(comparte(100, 0, 500), /Demasiados/);
  await pasan(8); await comparte(1, 0, 550); // los que ya iban siguen
  await desde('200.1.2.4'); await comparte(101, 0, 500);
  for (let i = 0; i < 40; i++) { await desde(`2806:10:20:30::${i + 1}`); await comparte(200 + i, 0, 500); }
  await desde('2806:10:20:30:ffff::1'); await assert.rejects(comparte(300, 0, 500), /Demasiados/, 'cambiar de IPv6 en la misma red no sirve');
  await pasan(601); await desde('200.1.2.3'); await comparte(100, 0, 500);
  await assert.rejects(db.query('select * from privado.intentos')); await assert.rejects(db.query('select privado.origen()'));
  await dueno("do $$ begin if exists (select 1 from privado.intentos where origen like '%200.1%') then raise 'guarda la IP'; end if; end $$");
});

test('último paso: guarda cuándo pasó por cada parada, sin contar inventos', async () => {
  const { db, comparte, pasan, dueno } = await abrir();
  const paso = async (m: number, s = 0) => (await db.query<any>('select public.ultimo_paso(1, $1, $2) as x', [s, m])).rows[0].x;
  await comparte(1, 0, 1000); assert.equal(await paso(1000), null, 'un envío suelto no cuenta');
  await pasan(20); await comparte(1, 0, 1300);
  for (const m of [1000, 1300]) assert.equal(await paso(m), 0);
  assert.equal(await paso(1600), null); assert.equal(await paso(1000, 1), null);
  await dueno("update privado.pasos set hora = hora - interval '10 minutes'");
  await pasan(30); await comparte(1, 0, 1800);
  assert.equal(await paso(1300), 600); assert.equal(await paso(1600), 0);
  await dueno("update privado.pasos set hora = hora - interval '7 hours'"); assert.equal(await paso(1600), null);
  await assert.rejects(db.query('select * from privado.pasos'));
});

test('el servidor conoce el largo de cada línea', () => {
  const m = sql.match(/array\[(\[.*?\])\]\)\[p_linea/)![1], largos = JSON.parse(`[${m}]`);
  for (const s of TODOS) assert.equal(largos[s.linea - 1][s.sentido], Math.round(s.acum.at(-1)!), `L${s.linea} ${s.sentido}`);
});

test('servidor: limpia solo lo vencido y conoce el ciclo a Alpha', async () => {
  const { db, dueno, comparte, pasan } = await abrir();
  const quedan = async () => { await db.exec('reset role'); const r = (await db.query<any>('select (select count(*)::int from public.viajes) v, (select count(*)::int from privado.intentos) i')).rows[0]; await db.exec('set role anon'); return [r.v, r.i]; };
  await comparte(1, 1, 60, 6); await pasan(3000); await comparte(2, 0, 20, 6);
  await dueno('select privado.limpiar()'); assert.deepEqual(await quedan(), [2, 1]);
  await pasan(700); await dueno('select privado.limpiar()'); assert.deepEqual(await quedan(), [1, 0]);
  await assert.rejects(db.query('select privado.limpiar()')); await assert.rejects(comparte(3, 0, 1900, 6), /no existe/);
});
test('servidor: los cambios 007 y 008 dejan un servidor en uso igual que uno nuevo', async () => {
  const cambios = ['007-ciclo-alpha', '008-alimentadoras'].map((x) => readFileSync(new URL(`../servidor/cambios/${x}.sql`, import.meta.url), 'utf8')), { db } = await abrir();
  await db.exec('reset role');
  const foto = async () => JSON.stringify((await db.query(`select (select json_agg(e order by linea, sentido, estacion) from privado.estaciones e) e, (select json_agg(json_build_array(relname, relrowsecurity, relacl::text) order by relname) from pg_class where relnamespace = 'privado'::regnamespace and relkind = 'r') t,
    (select json_agg(pg_get_constraintdef(oid) order by conname) from pg_constraint where conrelid = 'public.viajes'::regclass) c, (select json_agg(json_build_array(proname, pg_get_function_arguments(oid), prosrc, proacl::text) order by proname) from pg_proc where pronamespace in ('public'::regnamespace, 'privado'::regnamespace)) f`)).rows);
  const nuevo = await foto();
  await db.exec("delete from privado.estaciones where linea >= 6; drop table privado.alimentadoras, privado.correcciones, privado.aviso; drop function public.corregir(int, int, int, text), public.aviso_app(); alter table public.viajes add constraint viajes_linea_check check (linea between 1 and 5); drop function privado.limpiar(); create or replace function public.compartir(p_viaje uuid, p_linea int, p_sentido int, p_metros real) returns void language plpgsql security definer set search_path = '' as $$ begin end $$; drop function public.camiones(boolean); create function public.camiones() returns int language sql as 'select 1'; grant execute on function public.camiones() to anon");
  assert.notEqual(await foto(), nuevo); for (const c of cambios) await db.exec(c); assert.equal(await foto(), nuevo);
});

test('servidor: alimentadoras, sin que las versiones anteriores las reciban', async () => {
  const { db, comparte, pasan, ver } = await abrir(), todas = async () => (await db.query<any>('select * from public.camiones(p_todas => true) order by linea')).rows;
  const r = RUTAS.find((x) => x.clave === 'A30')!;
  await comparte(1, 0, 500, r.id); await comparte(2, 0, 500, 2); await pasan(30); await comparte(1, 0, 900, r.id); await comparte(2, 0, 900, 2);
  assert.deepEqual((await ver()).map((c) => c.linea), [2]); assert.deepEqual((await todas()).map((c) => c.linea), [2, r.id]);
  await db.query('select public.bajar($1)', [id(1)]); assert.deepEqual((await todas()).map((c) => c.linea), [2]);
  await assert.rejects(comparte(3, 0, 9000, r.id), /no existe/); await assert.rejects(comparte(3, 0, 10, 1305), /no existe/); await assert.rejects(comparte(3, 1, 10, 9030), /no existe/);
  await assert.rejects(db.query('select * from privado.alimentadoras'));
  await db.exec('reset role');
  const guardado = (await db.query<any>('select a.linea, a.sentido, a.largo, (select json_agg(e.metros order by e.estacion) from privado.estaciones e where e.linea = a.linea and e.sentido = a.sentido) m from privado.alimentadoras a order by 1, 2')).rows;
  assert.deepEqual(guardado, RUTAS.flatMap((x) => x.sentidos).map((s) => ({ linea: s.linea, sentido: s.sentido, largo: Math.floor(s.acum.at(-1)!), m: s.estaciones.map((e) => e.metros) })).sort((a, b) => a.linea - b.linea || a.sentido - b.sentido));
});

test('la fecha del ciclo: sin poner es null, y se puede poner y quitar', async () => {
  const { db, dueno } = await abrir(), dice = async () => (await db.query<{ x: unknown }>('select public.ciclo_app() as x')).rows[0].x;
  assert.equal(await dice(), null);
  await dueno("update privado.version set ciclo_desde = '2027-01-15 00:00 America/Mexico_City'");
  assert.equal(Number(await dice()), Date.UTC(2027, 0, 15, 6));
  await dueno('update privado.version set ciclo_desde = null'); assert.equal(await dice(), null);
  await assert.rejects(db.query("update privado.version set numero = '9.9.9'"));
});
