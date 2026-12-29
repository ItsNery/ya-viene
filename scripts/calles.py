"""Las calles del mapa, para que se vea sin internet: assets/mapa/calles/{z}/{x}/{y}.pbf y assets/mapa/letras.

    pip install pyarrow shapely tippecanoe && python3 scripts/calles.py
    npm install --prefix /tmp/letras fontnik && NODE_PATH=/tmp/letras/node_modules node scripts/letras.js

Salen de Overture Maps, que a su vez sale de OpenStreetMap (licencia ODbL): por eso el crédito en la pantalla del mapa.
Overture solo guarda sus últimas publicaciones. Si falla, pon la más nueva en VERSION: https://docs.overturemaps.org/release-calendar/
"""
import json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import pyarrow.fs as fs, pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import box, mapping

VERSION = '2026-12-16.0'
CAJA = (-98.36, 18.89, -98.02, 19.17)  # la misma que CAJA en src/mapaEstilo.ts
SALE = Path(__file__).parent.parent / 'assets/mapa/calles'
# Desde qué acercamiento se ve cada calle.
CALLES = {'motorway': 9, 'trunk': 9, 'primary': 10, 'secondary': 11, 'tertiary': 12, 'residential': 13, 'unclassified': 13, 'living_street': 13, 'pedestrian': 14}
CLASE = {'motorway': 'via', 'trunk': 'via', 'primary': 'avenida', 'secondary': 'avenida', 'tertiary': 'calle'}
VERDE = {'park', 'recreation_ground', 'garden', 'nature_reserve', 'cemetery', 'golf_course', 'forest', 'wood'}

s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': os.environ['HTTPS_PROXY'], 'tls_ca_file_path': os.environ.get('SSL_CERT_FILE')} if os.environ.get('HTTPS_PROXY') else {}))
marco = box(*CAJA)

def bajar(tema, tipo, columnas):
    archivos = [f.path for f in s3.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/{VERSION}/theme={tema}/type={tipo}'))]
    def tocan(a):
        m = pq.ParquetFile(s3.open_input_file(a)).metadata
        c = {m.schema.column(i).path: i for i in range(len(m.schema))}
        e = lambda g, k: m.row_group(g).column(c['bbox.' + k]).statistics
        return [(a, g) for g in range(m.num_row_groups) if e(g, 'xmin').min <= CAJA[2] and e(g, 'xmax').max >= CAJA[0] and e(g, 'ymin').min <= CAJA[3] and e(g, 'ymax').max >= CAJA[1]]
    def leer(x):
        r = []
        for o in pq.ParquetFile(s3.open_input_file(x[0])).read_row_group(x[1], columns=['geometry', 'bbox', *columnas]).to_pylist():
            b = o['bbox']
            if b['xmin'] <= CAJA[2] and b['xmax'] >= CAJA[0] and b['ymin'] <= CAJA[3] and b['ymax'] >= CAJA[1]:
                g = wkb.loads(o['geometry']).intersection(marco)
                if not g.is_empty: r.append((o, g))
        return r
    with ThreadPoolExecutor(16) as t: grupos = [x for y in t.map(tocan, archivos) for x in y]
    with ThreadPoolExecutor(8) as t: return [x for y in t.map(leer, grupos) for x in y]

ABREVIA = {'Avenida': 'Av.', 'Boulevard': 'Blvd.', 'Bulevar': 'Blvd.', 'Calzada': 'Calz.', 'Privada': 'Priv.', 'Prolongación': 'Prol.', 'Calle': ''}
def limpio(n):
    """Corto, y solo con letras que traen los archivos de assets/mapa/letras: con una que falte, no se dibuja el nombre."""
    if not n: return None
    n = n.replace('’', "'").replace('‘', "'").replace('–', '-').replace('“', '"').replace('”', '"').strip()
    p = n.split(' ')
    if len(p) > 1 and p[0] in ABREVIA: n = ' '.join([ABREVIA[p[0]], *p[1:]]).strip()
    return n if n and all(ord(c) < 256 for c in n) else None

def main():
    tmp = Path(tempfile.mkdtemp())
    def capa(nombre, cosas):
        with open(tmp / f'{nombre}.json', 'w') as f:
            for g, props, z in cosas: f.write(json.dumps({'type': 'Feature', 'tippecanoe': {'minzoom': z}, 'properties': {k: v for k, v in props.items() if v}, 'geometry': mapping(g)}, ensure_ascii=False) + '\n')
        return nombre
    with ThreadPoolExecutor(3) as t:
        calles, agua, suelo = [t.submit(bajar, *x) for x in [('transportation', 'segment', ['class', 'subtype', 'names']), ('base', 'water', ['class', 'subtype']), ('base', 'land_use', ['class', 'subtype'])]]
        calles, agua, suelo = calles.result(), agua.result(), suelo.result()
    nombre = lambda o: limpio((o['names'] or {}).get('primary'))
    capa('calles', [(g, {'c': CLASE.get(o['class'], 'chica'), 'n': nombre(o)}, CALLES[o['class']]) for o, g in calles if o['subtype'] == 'road' and o['class'] in CALLES and g.geom_type in ('LineString', 'MultiLineString')])
    capa('agua', [(g, {}, 9 if g.area > 1e-5 else 12) for o, g in agua if g.geom_type in ('Polygon', 'MultiPolygon')])
    capa('rios', [(g, {}, 11) for o, g in agua if o['subtype'] == 'river' and g.geom_type in ('LineString', 'MultiLineString')])
    capa('verde', [(g, {}, 10 if g.area > 1e-5 else 13) for o, g in suelo if o['class'] in VERDE and g.geom_type in ('Polygon', 'MultiPolygon')])
    shutil.rmtree(SALE, ignore_errors=True); SALE.parent.mkdir(parents=True, exist_ok=True)
    # Sin comprimir: quien los lee de adentro de la app no los descomprime. El APK ya los guarda comprimidos.
    subprocess.run(['tippecanoe', '-q', '--force', '-e', str(SALE), '-Z9', '-z14', '--no-tile-compression', '--no-tile-size-limit', '--no-feature-limit', '--drop-rate=1',
                    '--coalesce', '--reorder', '--simplification=4', '--no-tiny-polygon-reduction', '-b', '8',
                    *[a for n in ('calles', 'agua', 'rios', 'verde') for a in ('-L', f'{n}:{tmp / n}.json')]], check=True)
    (SALE / 'metadata.json').unlink(missing_ok=True); shutil.rmtree(tmp)
    f = list(SALE.rglob('*.pbf')); print(len(f), 'mosaicos,', round(sum(x.stat().st_size for x in f) / 1e6, 1), 'MB; el más grande,', max(x.stat().st_size for x in f) // 1000, 'kB')

if __name__ == '__main__': main()
