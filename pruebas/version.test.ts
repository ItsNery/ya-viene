import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { esMenor } from '../src/comparar';
const lee = (x: string) => readFileSync(new URL(`../servidor/${x}`, import.meta.url), 'utf8');

test('comparar versiones', () => {
  for (const [a, b] of [['0.4.1', '0.5.0'], ['0.9.0', '0.10.0'], ['0.4.1', '0.4.2'], ['0.9.9', '1.0.0']]) { assert.ok(esMenor(a, b), a); assert.ok(!esMenor(b, a), b); }
  assert.ok(!esMenor('0.4.1', '0.4.1')); assert.ok(!esMenor('0.4.1', 'v9')); assert.ok(!esMenor('0.4.1', ''));
});
test('version_app: se lee sin cuenta, pero no se cambia', async () => {
  const db = new PGlite(); await db.exec('create role anon; create role authenticated;'); await db.exec(lee('esquema.sql'));
  await db.exec("update privado.version set numero = '0.5.0'; set role anon");
  assert.equal((await db.query<any>('select public.version_app() v')).rows[0].v, '0.5.0');
  await assert.rejects(db.exec("update privado.version set numero = '9.9.9'"));
  await db.exec('reset role'); await assert.rejects(db.exec("update privado.version set numero = 'x'"));
  await assert.rejects(db.exec("insert into privado.version values (false, '1.0.0')"));
});
test('el cambio 003 deja lo mismo que el esquema', async () => {
  const db = new PGlite(); await db.exec('create role anon; create role authenticated;'); await db.exec(lee('esquema.sql'));
  await db.exec('drop function public.version_app(); drop table privado.version'); await db.exec(lee('cambios/003-version.sql'));
  await db.exec('set role anon'); assert.equal((await db.query<any>('select public.version_app() v')).rows[0].v, '0.4.1');
});
