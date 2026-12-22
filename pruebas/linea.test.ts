import test from 'node:test';
import assert from 'node:assert/strict';
import { acumular, decidir, llegada, proyectar, type Punto, type Sentido, type Viaje } from '../src/linea';
const T: Punto[] = [[19, -98.2], [19.01, -98.2], [19.01, -98.19]], A = acumular(T);
const S: Sentido = { linea: 1, sentido: 0, hacia: '', traza: T, acum: A, estaciones: [] };
const v = (): Viaje => ({ id: 'x', linea: 1, sentido: 0, destino: A[2], parada: '', max: 400, hora: 0, fueraDesde: null });
test('proyecta sobre el trazo, mide lo lejos y respeta el rango', () => {
  const p = proyectar([19.005, -98.1995], T, A);
  assert.ok(Math.abs(p.metros - 556.6) < 1); assert.ok(Math.abs(p.lejos - 52.6) < 1);
  assert.ok(Math.abs(proyectar([19.005, -98.2], T, A, 700).metros - 700) < 1e-6);
});
test('llegada según antigüedad del dato y camión que ya pasó', () => {
  const c = { metros: 1000, hace: 10, velocidad: 5 };
  assert.equal(llegada(c, 2000), 190); assert.equal(llegada(c, 500), null);
});
test('envía en ruta, ignora GPS impreciso, termina al llegar', () => {
  assert.equal(decidir(v(), { punto: [19.005, -98.2], precision: 10, hora: 0 }, S).tipo, 'enviar');
  assert.equal(decidir(v(), { punto: [19.005, -98.2], precision: 500, hora: 0 }, S).tipo, 'ignorar');
  assert.deepEqual(decidir({ ...v(), max: 2000 }, { punto: [19.01, -98.1901], precision: 10, hora: 0 }, S), { tipo: 'terminar', motivo: 'llegaste' });
});
test('se apaga tras 3 min fuera, y volver reinicia la cuenta', () => {
  const x = v(), f = (hora: number) => decidir(x, { punto: [19.005, -98.21], precision: 10, hora }, S).tipo;
  assert.equal(f(0), 'ignorar'); assert.equal(f(170000), 'ignorar'); assert.equal(f(181000), 'terminar');
  decidir(x, { punto: [19.005, -98.2], precision: 10, hora: 190000 }, S); assert.equal(x.fueraDesde, null);
});
