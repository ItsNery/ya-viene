// Las letras del mapa: assets/mapa/letras/{fuente}/0-255.pbf. Cómo correrlo está en scripts/calles.py.
const fontnik = require('fontnik'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
for (const [n, archivo] of [['Figtree', 'Figtree_600SemiBold'], ['FigtreeFuerte', 'Figtree_800ExtraBold']]) {
  const d = path.join(raiz, 'assets/mapa/letras', n);
  fs.mkdirSync(d, { recursive: true });
  // Con del 0 al 255 alcanza para el español.
  fontnik.range({ font: fs.readFileSync(path.join(raiz, `assets/fuentes/${archivo}.ttf`)), start: 0, end: 255 }, (e, x) => { if (e) throw e; fs.writeFileSync(path.join(d, '0-255.pbf'), x); console.log(n, x.length); });
}
