"""Convierte datos-fuente/alimentadoras.json en src/alimentadoras.json. Uso: python3 scripts/alimentadoras.py
Corre después de scripts/lineas.py: de ahí salen las estaciones con las que conecta cada ruta. Con --sql escribe las paradas para el servidor."""
import json, math, re, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent
D = json.loads((R / 'datos-fuente' / 'alimentadoras.json').read_text()); L = json.loads((R / 'src' / 'lineas.json').read_text())
K = 111320; C = math.cos(math.radians(19.05))
d = lambda a, b: math.hypot((a[0]-b[0])*K*C, (a[1]-b[1])*K)
# Clave y puntas de cada ruta, como en ruta.puebla.gob.mx (diciembre de 2026). El orden es el de la lista en la app.
RUTAS = {
    'A1': ('Tlaxcalancingo', 'San Bernabé Temoxtitla'), 'A2': ('Tlaxcalancingo', 'Santa Clara Ocoyucan'), 'A3': ('Tlaxcalancingo', 'Santa María Tonantzintla'), 'A4': ('Tlaxcalancingo', 'San Antonio Cacalotepec'),
    'A6': ('Maravillas', 'Lomas de Angelópolis'), 'A6A': ('Maravillas', 'Ciudad Judicial'), 'A8': ('Bosques de San Sebastián', 'Camino Real a Cholula'), 'A9': ('Bosques de San Sebastián', 'Reforma'), 'A10': ('Chachapa', 'Centro'), 'A11': ('Tlaxcalancingo', 'Centro'),
    'A21': ('Margaritas', 'San Ramón 4ta Sección'), 'A22': ('Margaritas', 'Colosio'), 'A23': ('Margaritas', 'San Ramón 3ra Sección'), 'A24': ('Tabachines', 'Hacienda Santa Clara'), 'A24B': ('Tabachines', 'Valle Paraíso'), 'A25': ('Pino Suárez', 'Santa Lucía'),
    'A26': ('Independencia', 'Balcones del Sur'), 'A26B': ('Independencia', 'Minerales del Sur'), 'A28': ('CC Centro Sur', 'Castillotla'), 'A29': ('Yucatán', 'Balcones del Sur (16 de Septiembre)'), 'A30': ('Yucatán', 'Hacienda del Cobre'), 'A31': ('Yucatán', 'Balcones del Sur (3 Sur)'),
    'A32': ('Torrecillas', 'Los Héroes'), 'A33': ('Diagonal Defensores', 'CAPU'), 'A35': ('Diagonal Defensores', 'Central de Abastos'), 'A36': ('Torrecillas', 'Angelópolis'),
    'A301': ('CAPU', '11 Sur'), 'A302': ('Las Torres', 'Los Héroes'), 'A303': ('Valsequillo', 'Los Héroes'), 'A304': ('CU BUAP', 'Torrecillas'), 'A306': ('Valsequillo', 'San Baltazar Tetela'), 'A307': ('Valsequillo', 'Santo Tomás Chautla'),
    'I1': ('Misiones', 'CAPU'), 'I2': ('Valsequillo', 'Bugambilias', 'Amozoc'), 'I2A': ('Chachapa', 'Bugambilias'), 'I3': ('Central Sur', 'Cholula'),
}
OTRA = {'Chachapa-Centro': 'A10', 'Tlaxcalancingo-Centro': 'A11'}
HACIA = {'Cap. Carlos Camacho': '11 Sur', 'San Antonio Acatepec': 'San Antonio Cacalotepec', 'Minerales del sur': 'Minerales del Sur', 'Balcones del Sur (16 de septiembre)': 'Balcones del Sur (16 de Septiembre)', 'Balcones del Sur (3 sur)': 'Balcones del Sur (3 Sur)'}
# Paradas sin calle con nombre a menos de 35 m: se ponen a mano, con la calle o el lugar más cercano.
A_MANO = {'27 La Resurrección': 'La Resurrección', 'BP1016': 'Blvd. del Niño Poblano y Blvd. Atlixcáyotl', 'CC1002': 'Periférico y 12 Sur', 'CC1005': '14 Sur y 111 D Oriente', 'CF1020': 'Carretera a Tetela y Priv. Ricardo Flores Magón',
          'CF1021': 'Carretera a Tetela y Priv. Ricardo Flores Magón', 'CE1055': 'Niños Héroes de Chapultepec', 'CE1056': 'Niños Héroes de Chapultepec', 'CF1011': 'Av. Revolución', 'CF1017': 'Tulipán', 'CF1019': 'Cerrada 44 Sur', 'CF1018': 'Santo Tomás Chautla y Jazmines',
          '131': 'Cto. San Gabriel y Lázaro Cárdenas', '56': 'Cto. San Gabriel y Mitzruel', '124': 'Estación Central y Cuetla', '123': 'Estación Central y Cuetla', '57': 'Estación Central y Tecali', 'FORJADORES B': 'Forjadores'}
# Las que sí traen nombre en el mapa de RUTA de la Línea 4.
CON_NOMBRE = [('La Guadalupana', -98.17728, 18.9801), ('Chapultepec', -98.15104, 19.00511), ('Chapultepec', -98.14946, 19.00677), ('Clavijero', -98.13811, 19.01427), ('Clavijero', -98.13792, 19.01604), ('Haras', -98.13042, 19.02545), ('Haras', -98.13084, 19.02688),
              ('Flor del Bosque', -98.12214, 19.03245), ('Casa Blanca', -98.11706, 19.03963), ('Bugambilias', -98.11323, 19.04609), ('Batán', -98.16574, 18.98955), ('Batán', -98.16345, 18.99128), ('Recta a Cholula', -98.27954, 19.06034), ('Recta a Cholula', -98.27698, 19.06024), ('Explanada', -98.27888, 19.07129)]
CORTO = [('Av. Licenciado Luis Donaldo Colosio Murrieta', 'Av. Colosio'), ('Av. Licenciado Miguel de la Madrid Hurtado', 'Av. Miguel de la Madrid'), ('Blvd. Carretera Federal Puebla-Tehuacán', 'Carretera a Tehuacán'), ('Carretera Federal Puebla-Tehuacán', 'Carretera a Tehuacán'),
         ('Carretera Federal a Tehuacán', 'Carretera a Tehuacán'), ('Federal a Tehuacán', 'Carretera a Tehuacán'), ('Carretera Federal Puebla-Atlixco', 'Carretera a Atlixco'), ('Carretera Federal Puebla Atlixco', 'Carretera a Atlixco'), ('Carretera Federal Puebla-Tlaxcala', 'Carretera a Tlaxcala'),
         ('Carretera a San Baltazar Tetela', 'Carretera a Tetela'), ('Blvd. Carlos Camacho Espíritu', 'Blvd. Camacho Espíritu'), ('Blvd. Licenciado Gustavo Díaz Ordaz', 'Blvd. Díaz Ordaz'), ('Blvd. Prolongación de la 11 Sur', 'Prol. 11 Sur'), ('Prol. de la ', 'Prol. '),
         ('Antiguo Camino Real', 'Camino Real'), ('Av. Defensores de la República', 'Defensores de la República'), ('Diagonal Defensores de la República', 'Diagonal Defensores'), ('Av. Manuel Espinosa Yglesias', '31 Poniente'), ('José María Morelos y Pavón', 'Morelos'),
         ('General Lázaro Cárdenas del Río', 'Lázaro Cárdenas'), ('Universidad Autónoma de ', 'U. A. de '), ('Primera Privada ', 'Priv. '), ('Segunda Privada ', 'Priv. '), ('Tercera Privada ', 'Priv. '), ('Retorno Primer Retorno', 'Retorno'), ('Cerrada Segunda de da ', 'Cerrada '),
         ('Glorieta de Avenida Montes Urales', 'Av. Montes Urales'), ('Camino Real Prolongación Bachilleres', 'Prol. Bachilleres'), ('Martires de Río Blanvo Ej', 'Mártires de Río Blanco'), ('Mártires de Rio Blanco', 'Mártires de Río Blanco'), ('Pino Suarez', 'Pino Suárez'), ('Ampliacion', 'Ampliación'),
         ('Gral. Ignacio Mejia 44', 'Ignacio Mejía'), ('Francisco Luna Gobierno', 'Francisco Luna'), ('Santa Rosario', 'Santo Rosario'), ('Blvd. Periférico Ecológico', 'Periférico'), ('Av. Periférico Ecológico', 'Periférico'), ('Periférico Ecológico', 'Periférico'), ('General ', ''), ('Profesor ', ''), ('Licenciado ', ''), (' Doctor ', ' ')]
def nombre(n):
    if n.startswith('Parada '): return A_MANO[n[7:]]
    n = re.sub(r' y a (?=Santo Tomás)', ' y Carretera a ', re.sub(r'^a (?=Santo Tomás)', 'Carretera a ', n))
    for a, b in CORTO: n = n.replace(a, b)
    a, *b = n.split(' y ')
    if b and a == ' y '.join(b): return a
    return re.sub(r' y (?=[IÍ][^aeouáéóú])', ' e ', n)

EST = {}  # estación -> puntos, uno por sentido
for l in L:
    for s in l['sentidos']:
        for e in s['estaciones']: EST.setdefault((3 if l['id'] in (5, 6) else l['id'], e['nombre']), []).append((e['lon'], e['lat']))
FIJAS = {n for _, n in EST}
def id_de(c):
    n, l = re.match(r'[AI](\d+)([AB]?)', c).groups()
    return (9000 if c[0] == 'I' else 1000) + int(n) * 10 + ' AB'.index(l or ' ')
largo = lambda T: sum(d(a, b) for a, b in zip(T, T[1:]))

def mide(T, q, cerca_de, desde):
    """En qué metro del trazo ya simplificado queda la parada, cerca de donde estaba en el original y después de la anterior."""
    m, o = 0, (1e9, cerca_de)
    for a, b in zip(T, T[1:]):
        l = d(a, b); u = max(0, min(1, ((q[0]-a[0])*(b[0]-a[0])*(K*C)**2 + (q[1]-a[1])*(b[1]-a[1])*K**2) / l**2)) if l else 0
        x = m + u*l; z = d(q, (a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u))
        if x > desde and abs(x - cerca_de) < 250: o = min(o, (z + abs(x - cerca_de) / 20, x))
        m += l
    return o[1]

# Una parada es de una estación si está a menos de esto; varias rutas comparten andén o quedan enfrente.
JUNTO = 260
paradas, indice, salida, raros = [], {}, [], []
def guarda(n, x, y):
    k = (n, round(y, 5), round(x, 5))
    if k not in indice: indice[k] = len(paradas); paradas.append(list(k))
    return indice[k]
for clave, puntas in RUTAS.items():
    pats = [p for p in D['P'] if OTRA.get(p['r'], p['r']) == clave]; S, con = [], {}
    for p in pats:
        T = [[round(a, 5), round(b, 5)] for a, b in p['t']]; tot = largo(T); E = []
        for m, i in p['e']:
            n, x, y = D['S'][i]
            if n not in FIJAS:
                c = min(CON_NOMBRE, key=lambda c: d(c[1:], (x, y)))
                n = c[0] if clave[0] == 'I' and d(c[1:], (x, y)) < 45 else nombre(n)
            E.append([m, n, x, y])
        # El trazo llega a la terminal, pero a veces la última parada con nombre queda antes.
        for fin in (0, 1):
            q = T[-1] if fin else T[0]; (l, n), cerca = min(((k, min(d(q, z) for z in v)) for k, v in EST.items()), key=lambda x: x[1]); u = E[-1 if fin else 0]
            if cerca < 130 and u[1] not in FIJAS and (tot - u[0] if fin else u[0]) > 120: E.insert(len(E) if fin else 0, [round(tot) if fin else 0, n, *q])
        # Dos seguidas con el mismo nombre: la segunda no ayuda a nadie si está pegada.
        o = []
        for e in E:
            if o and e[1] == o[-1][1] and e[0] - o[-1][0] < 90: continue
            o.append(e)
        antes = -1
        for e in o: e[0] = antes = max(antes + 1, round(mide(T, e[2:], e[0], antes)))
        for z, (m, n, x, y) in enumerate(o):
            punta = z in (0, len(o) - 1)
            # Pegadas a una punta puede haber dos estaciones de la misma línea: cuenta la más cercana.
            mejor = {}
            for (l, est), v in EST.items():
                c = min(d((x, y), q) for q in v)
                if c < (JUNTO if punta else 90) and (punta or est == n) and c < mejor.get(l, (1e9,))[0]: mejor[l] = (c, est)
            for l, (c, est) in mejor.items(): con[l, est] = min(con.get((l, est), 1e9), c)
        h = HACIA.get(p['h'], p['h'])
        if clave == 'A301' and p['h'] == 'CC': h = '11 Sur'
        S.append({'hacia': h, 'traza': [round(v, 5) for a in T for v in (a[1], a[0])], 'paradas': [[min(m, int(tot)), guarda(n, x, y)] for m, n, x, y in o]})
        if h not in puntas and not any(h in q for q in puntas): raros.append((clave, h))
    if not con:
        k, c = min(((k, min(d(q, z) for z in v for p in pats for q in (p['t'][0], p['t'][-1]))) for k, v in EST.items()), key=lambda x: x[1])
        if c < 600: con[k] = c
    salida.append({'id': id_de(clave), 'clave': clave, 'entre': puntas, 'conecta': [f'{l}|{e}' for l, e in sorted(con)], 'sentidos': S})
assert len({r['id'] for r in salida}) == len(RUTAS)
(R / 'src' / 'alimentadoras.json').write_text(json.dumps({'paradas': paradas, 'rutas': salida}, ensure_ascii=False, separators=(',', ':')))
if '-v' in sys.argv:
    print('sentido que no coincide:', raros)
    for r in salida: print(r['id'], r['clave'], r['entre'], r['conecta'], [(s['hacia'], len(s['paradas']), paradas[s['paradas'][0][1]][0], paradas[s['paradas'][-1][1]][0]) for s in r['sentidos']])
if '--sql' in sys.argv: print(json.dumps([[r['id'], i, math.floor(largo([(s['traza'][j+1], s['traza'][j]) for j in range(0, len(s['traza']), 2)])), [p[0] for p in s['paradas']]] for r in salida for i, s in enumerate(r['sentidos'])], separators=(',', ':')))
