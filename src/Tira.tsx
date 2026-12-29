import { View } from 'react-native';
import { indice, type Camion, type Sentido } from './linea';
import { enLinea, type Tramo } from './red';
import { AMARILLO, COLOR, Text, TINTA, useTema } from './ui';

/** Tu tramo de un vistazo: una marca por estación y los camiones que van contigo. */
export function Tira({ s: o, t, lista, mio }: { s: Sentido; t: Tramo; lista: Camion[]; mio?: string }) {
  const { s, c } = useTema(), de = o.estaciones.findIndex((e) => e.metros === t.sube.metros), a = o.estaciones.findIndex((e) => e.metros === t.baja.metros), n = a - de;
  if (de < 0 || n < 1) return null;
  const van = lista.filter((x) => x.sentido === o.sentido).flatMap((v) => { const m = enLinea(v, o.linea), k = m === null ? -1 : (indice(m, o.estaciones) - de) / n; return k >= 0 && k <= 1 ? [{ v, k }] : []; });
  const punta = 18, medio = Math.max(4, Math.min(11, 150 / n));
  return (
    <View accessible accessibilityLabel={`De ${t.sube.nombre} a ${t.baja.nombre}, ${n === 1 ? 'la siguiente' : `${n} ${o.linea >= 1000 ? 'paradas' : 'estaciones'}`}. ${van.length ? `${van.length} ${van.length === 1 ? 'camión' : 'camiones'} en el tramo.` : ''}`}>
      <View style={{ height: 26, marginHorizontal: punta / 2 }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 11, height: 4, backgroundColor: c.linea(o.linea) }} />
        {Array.from({ length: n + 1 }, (_, i) => { const yo = !i || i === n, d = yo ? punta : medio; return <View key={i} style={{ position: 'absolute', left: `${(100 * i) / n}%`, marginLeft: -d / 2, top: 13 - d / 2, width: d, height: d, borderRadius: d / 2, borderWidth: yo ? 3 : medio < 7 ? 1 : 2, borderColor: c.linea(o.linea), backgroundColor: yo ? AMARILLO : c.fondo }} />; })}
        {van.map(({ v, k }) => <View key={v.id} style={{ position: 'absolute', left: `${100 * k}%`, marginLeft: -15, top: 3, width: 30, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: v.id === mio ? TINTA : '#fff', backgroundColor: v.id === mio ? AMARILLO : COLOR[o.linea], alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 16, height: 6, borderRadius: 2, backgroundColor: v.id === mio ? TINTA : '#fff' }} /></View>)}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 24, marginTop: 4 }}><Text style={[s.suave, { flexShrink: 1, color: c.tinta }]}>{t.sube.nombre}</Text><Text style={[s.suave, { flexShrink: 1, color: c.tinta, textAlign: 'right' }]}>{t.baja.nombre}</Text></View>
    </View>
  );
}
