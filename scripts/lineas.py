"""Convierte datos-fuente/*.kmz en src/lineas.json. Uso: python3 scripts/lineas.py"""
import json, math, re, sys, zipfile
import xml.etree.ElementTree as X
from pathlib import Path
R = Path(__file__).resolve().parent.parent
L = [  # id, archivo, trazos de ida y de regreso, y a dónde va cada uno
    (1, 'TRONCAL_-_Chachapa-Tlaxcalancingo.kmz', ('Ida', 'Chachapa'), ('Regreso', 'Tlaxcalancingo')),
    (2, 'TRONCAL_-_Margaritas-Diagonal.kmz', ('Ida', 'Margaritas'), ('Regreso', 'Diagonal')),
    (3, 'TRONCAL_1_-_Valsequillo_-_CAPU.kmz', ('Ida', 'CAPU'), ('Regreso', 'Valsequillo')),
    (4, 'Troncal_FINSA_-_Valsequillo.kmz', ('Troncal L4 FINSA - Valsequillo', 'Valsequillo'), ('Troncal L4 Valsequillo - FINSA', 'FINSA')),
    # El ciclo que reemplaza al servicio a Alpha. El sentido 0 es el que va como la Línea 3 hacia CAPU.
    (6, 'Troncal_-_Alpha_-_16_de_Septiembre.kmz', ('Regreso _ Alpha - 16 de Septiembre', '16 de Septiembre'), ('Ida _ 16 de Septiembre - Alpha', 'Alpha')),
]
FIJOS = {'Villas Periérico': 'Villas Periférico', 'Heroes': 'Héroes', 'Finsa': 'FINSA', 'Parque Finsa': 'Parque FINSA', 'Cfe San Lorenzo': 'CFE San Lorenzo',
         'Villas Perierico': 'Villas Periférico', 'Recta A Cholula': 'Recta a Cholula', '16 De Septiembre': '16 de Septiembre', 'Hospital De La Mujer': 'Hospital de la Mujer',
         'Atlixcayotl': 'Atlixcáyotl', 'Tunel 5 de mayo': 'Túnel 5 de Mayo', 'Sanctorum': 'Sanctórum', 'Diagonal Ote.': 'Diagonal Oriente', 'Diagonal Pte.': 'Diagonal Poniente'}
# El KMZ pone todas las estaciones en los dos sentidos, pero en estas el camión solo para en uno (visto en la calle).
NO_PARA = {(2, 'Margaritas'): {'Diagonal Oriente', 'IMSS'}, (2, 'Diagonal'): {'Zaragoza'}, (4, 'Valsequillo'): {'Explanada'},
           # En Camacho el ciclo solo para hacia 16 de Septiembre, donde todos bajan (lo confirmó RUTA en Facebook, diciembre de 2026).
           (6, 'Alpha'): {'C.C. Camacho Espíritu'}}
t = lambda e: e.tag.split('}')[-1]
K = 111320; C = math.cos(math.radians(19.05))
xy = lambda p: (p[1] * K * C, p[0] * K)

def simplifica(p, tol=4):
    if len(p) < 3: return p
    a, b = xy(p[0]), xy(p[-1]); l2 = (b[0]-a[0])**2 + (b[1]-a[1])**2
    def dist(q):
        q = xy(q); u = max(0, min(1, ((q[0]-a[0])*(b[0]-a[0]) + (q[1]-a[1])*(b[1]-a[1])) / l2)) if l2 else 0
        return math.hypot(q[0]-a[0]-u*(b[0]-a[0]), q[1]-a[1]-u*(b[1]-a[1]))
    i = max(range(1, len(p)-1), key=lambda i: dist(p[i]))
    return [p[0], p[-1]] if dist(p[i]) < tol else simplifica(p[:i+1], tol)[:-1] + simplifica(p[i:], tol)

def minimos(p, traza):
    """Cada pasada de la traza cerca del punto: (metros, distancia)."""
    m, out = 0, []
    for a, b in zip(traza, traza[1:]):
        A, B, Q = xy(a), xy(b), xy(p); l = math.dist(A, B)
        u = max(0, min(1, ((Q[0]-A[0])*(B[0]-A[0]) + (Q[1]-A[1])*(B[1]-A[1])) / l**2)) if l else 0
        out.append((m + u*l, math.hypot(Q[0]-A[0]-u*(B[0]-A[0]), Q[1]-A[1]-u*(B[1]-A[1])))); m += l
    return min(out, key=lambda x: x[1]), m

def nombre(s, linea):
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r' [AB]$', '', s).title() if linea == 4 else re.sub(r'^\d\d[ab]? (?=\S)', '', s)
    return FIJOS.get(s, s)

salida = []
for id_, archivo, *sentidos in L:
    z = zipfile.ZipFile(R / 'datos-fuente' / archivo); r = X.fromstring(z.read('doc.kml'))
    trazos, puntos, colores = {}, [], {}
    estilos = {e.get('id'): next((c.text for c in e.iter() if t(c) == 'color'), None) for e in r.iter() if t(e) == 'Style'}
    for pm in (e for e in r.iter() if t(e) == 'Placemark'):
        n = next(c.text for c in pm if t(c) == 'name').strip()
        co = [(float(a[1]), float(a[0])) for a in (s.split(',') for s in next(c.text for c in pm.iter() if t(c) == 'coordinates').split())]
        if any(t(e) == 'LineString' for e in pm.iter()): trazos[n] = co; colores[n] = next((c.text for c in pm if t(c) == 'styleUrl'), '')
        elif n != 'Limones': puntos.append((n, co[0]))  # el ramal Limones queda fuera por ahora
    if '-v' in sys.argv: print('\nLINEA', id_, colores, {k: v for k, v in estilos.items() if 'normal' in (k or '')})
    S = []
    for clave, hacia in sentidos:
        T = simplifica(trazos[clave]); E = {}
        for n, p in puntos:
            (m, d), total = minimos(p, T); nm = nombre(n, id_)
            if nm not in E or d < E[nm][1]: E[nm] = (m, d, p)
        usa = sorted(((m, d, n, p) for n, (m, d, p) in E.items() if d < 80 and n not in NO_PARA.get((id_, hacia), ())), key=lambda x: x[0])
        if '-v' in sys.argv: print(f'-> {hacia} {total/1000:.1f} km, {len(T)} pts:', ', '.join(f'{n} {m:.0f}({d:.0f})' for m, d, n, _ in usa), '\n   FUERA:', [(n, round(d)) for n, (m, d, _) in E.items() if d >= 80])
        S.append({'hacia': hacia, 'traza': [[round(a, 5), round(b, 5)] for a, b in T], 'estaciones': [{'nombre': n, 'lat': round(p[0], 5), 'lon': round(p[1], 5), 'metros': round(m)} for m, _, n, p in usa]})
    salida.append({'id': id_, 'sentidos': S})
# El otro servicio de la Línea 3 (aquí el 5): igual que la 3 hasta Cristal, y de ahí a Prados Agua Azul y Alpha.
ramal, tres = json.loads((R / 'datos-fuente' / 'ramal-alpha.json').read_text()), salida[2]['sentidos']
S = []
for i, hacia in enumerate(('Alpha', 'Valsequillo')):
    T, E = tres[i]['traza'], tres[i]['estaciones']; k = next(j for j, e in enumerate(E) if e['nombre'] == 'Cristal'); corte = E[k]['metros']
    m, metros = 0, [0]
    for a, b in zip(T, T[1:]): m += math.dist(xy(a), xy(b)); metros.append(m)
    if i == 0: T = [p for p, m in zip(T, metros) if m < corte] + ramal['ida']; E = [(e['nombre'], (e['lat'], e['lon'])) for e in E[:k+1]] + list(ramal['estaciones'].items())
    else: T = ramal['regreso'] + [p for p, m in zip(T, metros) if m > corte]; E = list(ramal['estaciones'].items())[::-1] + [(e['nombre'], (e['lat'], e['lon'])) for e in E[k:]]
    T = [[round(a, 5), round(b, 5)] for a, b in T]
    S.append({'hacia': hacia, 'traza': T, 'estaciones': [{'nombre': n, 'lat': round(p[0], 5), 'lon': round(p[1], 5), 'metros': round(minimos(p, T)[0][0])} for n, p in E]})
salida.append({'id': 5, 'sentidos': S}); salida.sort(key=lambda l: l['id'])
(R / 'src' / 'lineas.json').write_text(json.dumps(salida, ensure_ascii=False, separators=(',', ':')))
