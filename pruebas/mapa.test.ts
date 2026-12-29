import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { enEstacion, RUTAS } from '../src/alimentadoras';
import { junto, salen, tocado } from '../src/enMapa';
import { distancia, puntoEn, type Camion } from '../src/linea';
import { ANDENES, CAJA, centroPara, claves, enCaja, encuadre, estilo, recorridos, red } from '../src/mapaEstilo';
import { PARADAS, SENTIDOS } from '../src/red';
import { enParada, type Reporte } from '../src/tiposReporte';

const C = { fondo: '#fff', tinta: '#000', suave: '#555', linea: (n: number) => `#color${n}` }, e = estilo(C, false);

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
  const usa = new Set([...e.layers.flatMap((l) => (l as any).layout?.['text-font'] ?? []), ...red(C, false, null).nombre.layout['text-font']]);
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
const vivo = (lista: Camion[], viejo = 0) => ({ lista, viejo, medidos: {} }), camion = (linea: number, sentido: 0 | 1, metros: number): Camion => ({ id: `${linea}${sentido}${metros}`, linea, sentido, metros, hace: 0, personas: 1, velocidad: null, reportes: {} });
test('al tocar se elige lo que está bajo el dedo', () => {
  for (const a of ANDENES) { const t = tocado([a.lat, a.lon], 17, []); assert.ok(t && 'anden' in t && distancia([t.anden.lat, t.anden.lon], [a.lat, a.lon]) < 1, a.id); }
  assert.equal(tocado([19.2, -98.05], 14, []), null);
  const a = ANDENES.find((x) => x.id === '1|18 Poniente')!, cerca: [number, number] = [a.lat + 0.0009, a.lon]; // a 100 m
  assert.ok(tocado(cerca, 13, [])); assert.equal(tocado(cerca, 17, []), null);
  const s = SENTIDOS.find((x) => x.linea === 1 && x.sentido === 0)!, c = camion(1, 0, s.estaciones[5].metros);
  assert.deepEqual(tocado([s.estaciones[5].lat, s.estaciones[5].lon], 16, [c]), { camion: c.id });
  const m = (s.estaciones[8].metros + s.estaciones[9].metros) / 2;
  assert.deepEqual(tocado(puntoEn(s, m), 16, [camion(1, 0, m)]), { camion: camion(1, 0, m).id });
});
test('una estación dice hacia dónde salen los camiones y en cuánto llega el primero', () => {
  for (const p of PARADAS) { const x = salen(p, vivo([])); assert.ok(x.every((y) => y.seg === null) && new Set(x.map((y) => y.hacia)).size === x.length, p.id); }
  assert.deepEqual(PARADAS.filter((p) => !salen(p, vivo([])).length).map((p) => p.id), ['2|Diagonal Oriente']);
  const s = SENTIDOS.find((x) => x.linea === 1 && x.sentido === 0)!, p = PARADAS.find((x) => x.id === `1|${s.estaciones[6].nombre}`)!, l = [camion(1, 0, s.estaciones[4].metros), camion(1, 0, s.estaciones[2].metros), camion(1, 0, s.estaciones[9].metros)];
  const con = salen(p, vivo(l)), ida = con.find((x) => x.hacia === s.hacia)!.seg!;
  assert.ok(Math.abs(ida - (s.estaciones[6].metros - s.estaciones[4].metros) / (17 / 3.6)) < 1);
  assert.ok(con.filter((x) => x.hacia !== s.hacia).every((x) => x.seg === null));
  assert.ok(salen(p, vivo(l, 100)).every((x) => x.seg === null), 'con datos viejos no se promete nada');
  assert.deepEqual(salen(PARADAS.find((x) => x.id === `1|${s.estaciones.at(-1)!.nombre}`)!, vivo([])).map((x) => x.hacia), [SENTIDOS.find((x) => x.linea === 1 && x.sentido === 1)!.hacia]);
});
test('los cambios a pie son a otra línea, una vez cada una y sin pasar de 300 m', () => {
  for (const p of PARADAS) { const x = junto(p), l = [p.linea, ...x.map((y) => y.p.linea)]; assert.ok(x.every((y) => y.d <= 300) && new Set(l).size === l.length, p.id); }
  assert.equal(junto(PARADAS.find((p) => p.id === '2|Diagonal Oriente')!)[0].p.id, '1|El Rayito');
});
test('la estación elegida queda arriba de su ficha', () => {
  const y = (lat: number) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2, [lon, lat] = centroPara([19.05, -98.2], 14, 120);
  assert.equal(lon, -98.2); assert.ok(lat < 19.05 && Math.abs((y(lat) - y(19.05)) * 512 * 2 ** 14 - 120) < 0.01);
});
test('al elegir una línea las demás se apagan, y sin elegir están todas prendidas', () => {
  const colores = (foco: number | null) => { const x = red(C, false, foco).linea.paint['line-color'] as any[]; return [1, 2, 3, 4].map((n) => x[x.indexOf(n, 2) + 1]); };
  assert.deepEqual(colores(null), ['#color1', '#color2', '#color3', '#color4']);
  assert.deepEqual(colores(2).map((x) => x.startsWith('#color')), [false, true, false, false]);
  assert.ok(colores(1021).every((x) => !x.startsWith('#color')), 'con el camión de una alimentadora se apagan las cuatro');
});
test('una estación dice sus reportes y hacia dónde, lo más urgente primero', () => {
  const r = (linea: number, sentido: 0 | 1, estacion: string, tipo: Reporte['tipo'], hace = 60): Reporte => ({ linea, sentido, estacion, tipo, personas: 1, hace });
  const s = SENTIDOS.find((x) => x.linea === 1 && x.sentido === 0)!, p = PARADAS.find((x) => x.id === '1|18 Poniente')!;
  const x = enParada([r(1, 0, p.nombre, 'acaba'), r(1, 1, p.nombre, 'acaba', 30), r(1, 0, p.nombre, 'cerrada'), r(1, 0, 'Pestalozzi', 'cerrada'), r(2, 0, p.nombre, 'cerrada')], p);
  assert.deepEqual(x.map((y) => [y.r.tipo, y.r.sentido]), [['cerrada', 0], ['acaba', 1], ['acaba', 0]]);
  assert.equal(x[0].hacia, s.hacia);
  const tres = SENTIDOS.find((y) => y.linea === 3 && y.hacia === 'CAPU')!, val = PARADAS.find((y) => y.id === `3|${tres.estaciones[1].nombre}`)!;
  assert.ok(enParada([r(3, tres.sentido, val.nombre, 'acaba')], val)[0].hacia.includes('CAPU'));
});
test('las alimentadoras se dibujan completas y con su clave', () => {
  const x = recorridos(RUTAS); assert.equal(x.features.length, RUTAS.reduce((n, r) => n + r.sentidos.length, 0));
  assert.ok(x.features.every((f) => f.properties.n && f.geometry.coordinates.length > 1 && f.geometry.coordinates.every(([lon, lat]) => enCaja([lat, lon]))));
  assert.deepEqual([...new Set(recorridos(enEstacion('1|Juárez-Serdán')).features.map((f) => f.properties.n))], ['A6', 'A6A', 'A9']);
  assert.deepEqual(recorridos([]).features, []);
});
test('las claves de las alimentadoras no caen sobre las líneas ni sus estaciones, y no falta ninguna', () => {
  const x = claves(RUTAS).features, faltan = RUTAS.filter((r) => !x.some((f) => f.properties.n === r.clave)).map((r) => r.clave);
  assert.deepEqual(faltan, []);
  const puntos = x.flatMap((f) => f.geometry.coordinates), cerca = Math.min(...puntos.map(([lon, lat]) => Math.min(...ANDENES.map((a) => distancia([lat, lon], [a.lat, a.lon])))));
  assert.ok(cerca > 100, `una clave queda a ${Math.round(cerca)} m de una estación`);
});
