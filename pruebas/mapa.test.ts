import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { RUTAS } from '../src/alimentadoras';
import { ANDENES, CAJA, enCaja, encuadre, estilo } from '../src/mapaEstilo';
import { PARADAS, SENTIDOS } from '../src/red';

const e = estilo({ fondo: '#fff', tinta: '#000', suave: '#555', linea: () => '#123456' }, false);

test('todas las líneas y alimentadoras caben en el mapa', () => {
  for (const s of [...SENTIDOS, ...RUTAS.flatMap((r) => r.sentidos)]) assert.ok(s.traza.every(enCaja), `${s.linea} hacia ${s.hacia}`);
  assert.ok(!enCaja([19.4326, -99.1332]));
  assert.ok(readFileSync('scripts/calles.py', 'utf8').includes(`CAJA = (${CAJA.map((x) => x.toFixed(2)).join(', ')})`), 'CAJA cambió solo en un lado');
});
test('cada estación sale, y dos veces solo donde los andenes están lejos', () => {
  assert.deepEqual(new Set(ANDENES.map((a) => a.id)), new Set(PARADAS.map((p) => p.id)));
  assert.equal(ANDENES.filter((a) => a.id === '1|18 Poniente').length, 1);
  assert.deepEqual(ANDENES.filter((a) => a.id === '4|Forjadores').map((a) => a.hacia).sort(), ['FINSA', 'Valsequillo']);
});
test('hay calles para todo el mapa y letras para todos los nombres', () => {
  const src = e.sources.calles as { minzoom: number; maxzoom: number };
  for (let z = src.minzoom; z <= src.maxzoom; z++) for (const a of ANDENES) {
    const n = 2 ** z, r = (a.lat * Math.PI) / 180, x = Math.floor(((a.lon + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n);
    assert.ok(existsSync(`assets/mapa/calles/${z}/${x}/${y}.pbf`), `${z}/${x}/${y}`);
  }
  for (const a of ANDENES) assert.ok([...a.nombre, ...(a.hacia ?? '')].every((c) => c.codePointAt(0)! < 256), a.nombre);
  const usa = new Set(e.layers.flatMap((l) => (l as any).layout?.['text-font'] ?? []));
  for (const f of usa) assert.ok(existsSync(`assets/mapa/letras/${f}/0-255.pbf`), f as string);
});
test('el mapa no le pide nada a internet', () => assert.ok(!/https?:/.test(JSON.stringify(e))));
test('el encuadre deja todo adentro, sin pasarse', () => {
  for (const r of RUTAS) {
    const t = r.sentidos.flatMap((s) => s.traza), W = 379, H = 320, { center, zoom } = encuadre(t, W, H, 34), k = 512 * 2 ** zoom, y = (lat: number) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
    const dx = Math.max(...t.map(([, lon]) => (Math.abs(lon - center[0]) / 360) * k)), dy = Math.max(...t.map(([lat]) => Math.abs(y(lat) - y(center[1])) * k));
    assert.ok(dx <= W / 2 - 33 && dy <= H / 2 - 33, r.clave);
    assert.ok(zoom === 16 || dx > W / 2 - 35 || dy > H / 2 - 35, `${r.clave} sale chiquita`);
  }
});
