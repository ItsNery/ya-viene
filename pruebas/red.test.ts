import './antes';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cuandoAvisar, decidir, distancia, faltan, indice, llegada, porDonde, segundosEntre, VEL_BASE, proyectar, type Punto, type Sentido, type Viaje } from '../src/linea';
import { aPie, CICLO, fecha, yaCiclo, detectar, duracion, enLinea, juntar, numero, rumbo, sirven, velBase, hayServicio, yEnMapa, recorte, PARADAS, parada, paradaCercana, planear, rutaDesde, SENTIDOS, sentido, renglones } from '../src/red';
const en = (s: Sentido, m: number): Punto => {
  const i = Math.max(1, s.acum.findIndex((x) => x >= m)), t = (m - s.acum[i - 1]) / (s.acum[i] - s.acum[i - 1] || 1);
  return [0, 1].map((k) => s.traza[i - 1][k] + t * (s.traza[i][k] - s.traza[i - 1][k])) as Punto;
};
const viaje = (s: Sentido, de: number, a: number): Viaje => ({ id: 'x', linea: s.linea, sentido: s.sentido, destino: a, parada: '', max: de, hora: 0, fueraDesde: null });
test('datos: 4 líneas y el servicio a Alpha, dos sentidos que terminan donde dicen, paradas en orden y pegadas al trazo', () => {
  assert.equal(SENTIDOS.length, 10);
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
      const c = detectar(en(s, e.metros), 15, u); assert.ok(c.some((x) => x.s === s || (s.linea === 5 && x.s.linea === 3 && x.s.sentido === s.sentido)), `L${s.linea} ${s.hacia} ${e.nombre}`); if (c.length > 1) dudas++; } }
  console.log(`# preguntaría en ${dudas} de ${n}`);
});
test('no detecta nada lejos de la red', () => assert.equal(detectar([19.2, -98.4], 10, PARADAS[5]).length, 0));
test('planea directo, con transbordo, y no confunde los dos Niño Poblano', () => {
  const r = (a: string, b: string) => planear(parada(a)!, parada(b)!)?.map((t) => t.linea).join();
  assert.equal(r('1|18 Poniente', '1|Universidad Tecnológica'), '1'); assert.equal(r('1|18 Poniente', '3|C.U. BUAP'), '1,3'); assert.equal(r('1|Niño Poblano', '2|Niño Poblano'), '1,2');
  assert.equal(r('2|Olivos', '3|C.U. BUAP'), '2,5'); assert.equal(r('4|FINSA', '1|18 Poniente'), '4,1');
  let sin: Record<string, number> = {}, tot = 0; for (const a of PARADAS) for (const b of PARADAS) if (a !== b) { tot++; const p = planear(a, b); if (!p) { const k = a.linea + '-' + b.linea; sin[k] = (sin[k] ?? 0) + 1; } }
  console.log('# sin ruta', JSON.stringify(sin), 'de', tot); assert.ok(Object.values(sin).reduce((x, y) => x + y, 0) <= 20);
});
test('acomoda la ruta a donde estás', () => {
  const p = (id: string) => parada(id)!, de = p('1|18 Poniente'), a = p('1|Universidad Tecnológica'), en = (q: { lat: number; lon: number }): Punto => [q.lat + 0.0004, q.lon];
  const ids = (r: ReturnType<typeof rutaDesde>) => r?.map((x) => x.id);
  assert.deepEqual(ids(rutaDesde(en(a), de, a)), [a.id, de.id], 'en el destino la voltea');
  assert.deepEqual(ids(rutaDesde(en(de), de, a)), [de.id, a.id]);
  assert.equal(rutaDesde([19.4, -99.1], de, a), null);
  for (const q of PARADAS) { const r = rutaDesde(en(q), de, a); if (r) { assert.ok(planear(r[0], r[1]), q.id); assert.notEqual(r[0].id, r[1].id); } }
});
test('duración y avisos', () => {
  const r = planear(parada('1|18 Poniente')!, parada('3|C.U. BUAP')!)!, min = duracion(r) / 60;
  console.log('# 18 Poniente a C.U. BUAP', Math.round(min), 'min'); assert.ok(min > 10 && min < 90);
  const e = sentido(1, 0).estaciones;
  assert.equal(faltan(e[0].metros, e[3].metros, e), 3); assert.equal(faltan(e[3].metros, e[3].metros, e), 0);
  assert.equal(porDonde(e[2].metros + 40, e), `Va en ${e[2].nombre}`); assert.equal(porDonde(e[2].metros + 70, e), `Va hacia ${e[3].nombre}`);
  assert.deepEqual([1, 2, 3, 9].map(cuandoAvisar), [1, 1, 2, 2]);
});
test('mapa: cada parada una vez, y los camiones avanzan en su sentido', () => {
  for (const l of [1, 2, 3, 4, 5]) {
    const f = renglones(l);
    for (const s of [0, 1] as const) { const e = sentido(l, s).estaciones; assert.deepEqual(f.map((r) => r[s]).filter(Boolean), (s ? [...e].reverse() : e).map((x) => x.nombre)); let antes = s ? Infinity : -1;
      for (const x of e) { const y = yEnMapa({ linea: l, sentido: s, metros: x.metros }); assert.ok(s ? y < antes : y > antes, `L${l} ${s} ${x.nombre}`); antes = y; } }
  }
  const e = sentido(1, 0).estaciones; assert.equal(indice((e[3].metros + e[4].metros) / 2, e), 3.5); assert.equal(indice(99999, e), e.length - 1);
});
test('horario de Puebla y tiempos medidos', () => {
  const h = (x: number) => Date.UTC(2026, 11, 23, x + 6, 30);
  assert.deepEqual([3, 4, 22, 23].map((x) => hayServicio(2, h(x))), [false, true, true, false]); assert.equal(hayServicio(4, h(22)), false);
  assert.ok(Math.abs(segundosEntre(100, 1100, 5) - 200) < 1e-6);
  assert.equal(segundosEntre(0, 500, 5, (t) => (t === 0 ? 100 : undefined)), 150);
  assert.ok(Math.abs(llegada({ metros: 125, hace: 10, velocidad: null }, 250, () => 60)! - 20) < 1e-6); assert.ok(VEL_BASE > 4);
});
test('estaciones de un solo sentido, y de una Diagonal a la otra no se sigue a bordo', () => {
  const p = (n: string) => parada(`2|${n}`)!, r = (a: string, b: string) => planear(p(a), p(b))!;
  assert.deepEqual(renglones(2).filter(([a, b]) => a !== b), [['Diagonal Poniente', 'Diagonal Oriente'], ['Esperanza', 'Nacozari'], ['Zaragoza', 'IMSS']]);
  for (const l of [1, 3, 5]) assert.ok(renglones(l).every(([a, b]) => a === b));
  assert.deepEqual(renglones(4).filter(([a, b]) => a !== b), [[null, 'Explanada']]);
  const ex = planear(parada('4|FINSA')!, parada('4|Explanada')!)!; assert.deepEqual([ex.at(-1)!.sentido, ex.at(-1)!.baja.nombre], [1, 'Explanada']);
  assert.equal(sentido(2, 0).estaciones[0].nombre, 'Diagonal Poniente');
  let [t] = r('Diagonal Poniente', 'IMSS'); assert.equal(t.baja.nombre, 'Zaragoza'); assert.ok(Math.abs(aPie(p('IMSS'), t.baja) - 183) < 15);
  [t] = r('Diagonal Oriente', 'Olivos'); assert.equal(t.sube.nombre, 'Diagonal Poniente'); assert.ok(aPie(p('Diagonal Oriente'), t.sube) > 250);
  [t] = r('Zaragoza', 'Nacozari'); assert.equal(t.sube.nombre, 'IMSS');
  [t] = r('IMSS', 'Diagonal Oriente'); assert.deepEqual([t.sube.nombre, t.baja.nombre], ['IMSS', 'Diagonal Oriente']); assert.equal(aPie(p('IMSS'), t.sube), 0);
  assert.equal(planear(p('Diagonal Oriente'), p('Diagonal Poniente')), null);
  const todas = PARADAS.filter((q) => q.linea === 2);
  for (const a of todas) for (const b of todas) for (const x of planear(a, b) ?? []) assert.ok(!(x.sube.nombre.startsWith('Diagonal') && x.baja.nombre.startsWith('Diagonal')), a.id + b.id);
});
test('la parada más cercana reconoce los dos andenes', () => {
  for (const s of SENTIDOS) for (const e of s.estaciones) { const { q, d } = paradaCercana([e.lat, e.lon]); assert.ok(d < 1 && (q.linea !== s.linea || q.nombre === e.nombre), `L${s.linea} ${s.hacia} ${e.nombre}: ${q.id} ${d}`); }
  assert.equal(paradaCercana([sentido(4, 1).estaciones.find((e) => e.nombre === 'Atlixco')!].map((e) => [e.lat, e.lon] as Punto)[0]).q.id, '4|Atlixco');
});
test('servicio a Alpha: transborda con la Línea 2 y se comparte el tramo con la 3', () => {
  const r = (a: string, b: string) => planear(parada(a)!, parada(b)!)!.map((t) => `${t.linea}/${t.sentido} ${t.sube.nombre}>${t.baja.nombre}`);
  assert.deepEqual(r('2|Alpha', '3|Cristal'), ['5/1 Alpha>Cristal']); assert.deepEqual(r('3|Cristal', '2|Alpha'), ['5/0 Cristal>Alpha']);
  assert.deepEqual(r('2|Olivos', '3|C.U. BUAP'), ['2/1 Olivos>Alpha', '5/1 Alpha>C.U. BUAP']);
  assert.deepEqual(r('2|Alpha', '3|C.C. Camacho Espíritu'), ['5/1 Alpha>Cristal', '3/0 Cristal>C.C. Camacho Espíritu']);
  assert.equal(planear(parada('2|Alpha')!, parada('3|Alpha')!), null);
  const t = (a: string, b: string) => planear(parada(a)!, parada(b)!)![0], L = (x: ReturnType<typeof t>) => sirven(x).map((y) => y.s.linea).sort().join();
  const j = t('3|Las Torres', '3|Cristal'), k = t('3|Cristal', '3|Las Torres'); assert.equal(L(j), '3,5'); assert.equal(rumbo(j), 'CAPU o Alpha'); assert.equal(L(k), '3,5'); assert.equal(rumbo(k), 'Valsequillo');
  assert.equal(L(t('3|Las Torres', '3|Analco')), '3'); assert.equal(L(t('3|Las Torres', '3|Alpha')), '5');
  for (const s of [0, 1] as const) for (const e of sentido(3, s).estaciones) { const m = enLinea({ linea: 3, sentido: s, metros: e.metros }, 5), o = sentido(5, s).estaciones.find((x) => x.nombre === e.nombre); assert.equal(m !== null, !!o, e.nombre); if (o) assert.ok(Math.abs(m! - o.metros) < 5, `${s} ${e.nombre} ${m} ${o.metros}`); }
  assert.ok(PARADAS.every((p) => p.linea < 5) && new Set(PARADAS.map((p) => p.id)).size === PARADAS.length); assert.equal(numero(5), 3);
});
test('servicio a Alpha: pregunta solo cuando importa, y no duplica camiones', () => {
  const d = (s: Sentido, sube: string, baja: string) => { const e = (n: string) => s.estaciones.find((x) => x.nombre === n)!; return detectar(en(s, e(sube).metros + 80), 15, e(baja)).map((c) => `${c.s.linea}/${c.s.sentido}`).sort().join(); };
  assert.equal(d(sentido(3, 0), 'Las Torres', 'Bomberos'), '3/0,5/0'); assert.equal(d(sentido(3, 1), 'Bomberos', 'Las Torres'), '3/1');
  assert.equal(d(sentido(5, 1), 'Prados Agua Azul', 'Las Torres'), '5/1'); assert.equal(d(sentido(5, 0), 'Las Torres', 'Alpha'), '5/0'); assert.equal(d(sentido(3, 0), 'Las Torres', 'Analco'), '3/0');
  const c = (linea: number, sentido: 0 | 1, metros: number, hace: number) => ({ id: `${linea}${sentido}`, linea, sentido, metros, hace, personas: 1, velocidad: null, reportes: { lleno: { valor: linea % 3, hace } } });
  const m = enLinea({ linea: 5, sentido: 1, metros: 5000 }, 3)!;
  const u = juntar([c(3, 1, m + 40, 9), c(5, 1, 5000, 2)]); assert.equal(u.length, 1); assert.deepEqual([u[0].linea, u[0].personas, u[0].hace, u[0].reportes.lleno!.valor], [3, 2, 2, 2]);
  assert.equal(juntar([c(3, 0, 3000, 1), c(5, 0, 3000, 1)]).length, 2); assert.equal(juntar([c(3, 1, m, 1), c(5, 1, 300, 1)]).length, 2);
});
test('la Línea 4 completa dura cerca de la hora que programa RUTA', () => { const x = duracion(planear(parada('4|FINSA')!, parada('4|Valsequillo')!)!) / 60; assert.ok(x > 55 && x < 65, String(x)); assert.equal(velBase(3), VEL_BASE); });

test('mapa: solo el tramo de tu viaje', () => {
  const ve = (r: ReturnType<typeof recorte>, s: 0 | 1) => renglones(r.servicio).slice(r.de, r.a + 1).map((x) => x[s]), m = (l: number, s: 0 | 1, n: string) => sentido(l, s).estaciones.find((e) => e.nombre === n)!.metros;
  const tramo = ['Las Torres', 'Biblioteca Central', 'C.U. BUAP', 'Margaritas'];
  assert.deepEqual(ve(recorte(3, 1, 'Las Torres', 'Margaritas'), 1), tramo);
  assert.deepEqual(ve(recorte(3, 0, 'Margaritas', 'Las Torres'), 0), tramo);
  const cerca = recorte(3, 1, 'Las Torres', 'Margaritas', m(3, 1, 'Bomberos') + 50); assert.deepEqual(ve(cerca, 1), [...tramo, 'San Baltazar', 'Bomberos']); assert.equal(cerca.lejos, false);
  const lejos = recorte(3, 1, 'Las Torres', 'Margaritas', m(3, 1, 'Analco')); assert.deepEqual(ve(lejos, 1), tramo); assert.equal(lejos.lejos, true);
  assert.deepEqual(ve(recorte(5, 1, 'Bomberos', 'Alpha'), 1), ['Bomberos', 'Cristal', 'Prados Agua Azul', 'Alpha']);
  assert.deepEqual(ve(recorte(3, 0, 'Margaritas', undefined, m(3, 0, 'C.U. BUAP') + 50), 0), ['C.U. BUAP', 'Margaritas'], 'arriba empieza donde vas');
  for (const s of SENTIDOS) for (const [i, x] of s.estaciones.entries()) for (const z of s.estaciones.slice(i + 1)) {
    const v = ve(recorte(s.linea, s.sentido, z.nombre, x.nombre, s.estaciones[0].metros), s.sentido); assert.ok(v.includes(x.nombre) && v.includes(z.nombre)); }
});
test('sin fecha del servidor sigue el Valsequillo-Alpha, y con ella cambia a la medianoche de Puebla', () => {
  assert.ok(Date.now() > Date.UTC(2026, 11, 30, 6)); assert.equal(CICLO, false);
  assert.deepEqual([...new Set(SENTIDOS.map((s) => s.linea))], [1, 2, 3, 4, 5]);
  const g = globalThis as { cicloDesde?: number }, dia = Date.UTC(2027, 1, 1, 6);
  g.cicloDesde = dia; assert.equal(yaCiclo(), false); assert.equal(fecha(dia), '1 de febrero');
  g.cicloDesde = Date.now() - 1; assert.equal(yaCiclo(), true);
  delete g.cicloDesde; assert.equal(yaCiclo(), false);
});
