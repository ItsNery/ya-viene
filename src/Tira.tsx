import { Text, View } from 'react-native';
import { faltan, type Estacion } from './linea';
import { s } from './ui';

const VENTANA = 6; // estaciones que se dibujan antes de la tuya

/** El camión acercándose a una parada, para ponerla sobre el color de la línea. */
export function Tira({ metros, hasta, estaciones, fin }: { metros: number; hasta: number; estaciones: Estacion[]; fin: string }) {
  const mia = estaciones.findIndex((e) => e.metros === hasta);
  if (mia < 1) return null;
  const desde = Math.max(0, mia - VENTANA), ver = estaciones.slice(desde, mia + 1), n = faltan(metros, hasta, estaciones);
  // Entre estación y estación mide lo mismo, aunque en la calle no: así caben y se leen.
  const lugar = (m: number) => {
    const i = ver.findIndex((e) => e.metros >= m);
    if (i < 0) return 1;
    return i === 0 ? 0 : (i - 1 + (m - ver[i - 1].metros) / (ver[i].metros - ver[i - 1].metros)) / (ver.length - 1);
  };
  const pct = (x: number) => `${x * 100}%` as const, lejos = metros < ver[0].metros - 60;
  return (
    <View accessible accessibilityLabel={n ? `Al camión le faltan ${n} estaciones para ${fin}` : `El camión está llegando a ${fin}`} style={{ marginTop: 16 }}>
      <View style={{ height: 28, marginHorizontal: 14 }}>
        <View style={{ position: 'absolute', top: 12, left: 0, right: 0, height: 4, borderRadius: 2, backgroundColor: '#ffffff80' }} />
        {ver.map((e, i) => { const r = i === ver.length - 1 ? 9 : 5; return <View key={e.nombre} style={{ position: 'absolute', left: pct(i / (ver.length - 1)), top: 14 - r, marginLeft: -r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: '#fff' }} />; })}
        <View style={{ position: 'absolute', left: pct(lugar(metros)), top: 1, marginLeft: -14, width: 28, height: 26, borderRadius: 7, backgroundColor: '#ffdf5d', borderWidth: 2, borderColor: '#111a3d', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 14, height: 7, borderRadius: 2, backgroundColor: '#111a3d' }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, marginTop: 4 }}>
        <Text style={[s.tiraT, { flex: 1 }]}>{lejos ? `Antes de ${ver[0].nombre}` : ver[0].nombre}</Text>
        <Text style={[s.tiraT, { flex: 1, textAlign: 'right', fontWeight: '700' }]}>{fin}</Text>
      </View>
    </View>
  );
}
