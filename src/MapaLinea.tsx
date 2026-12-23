import { View } from 'react-native';
import { type Camion } from './linea';
import { filas, sentido, yEnMapa } from './red';
import { AMARILLO, COLOR, Text, TINTA, useTema } from './ui';

const ALTO = 34;

/** La línea completa con los camiones de los dos sentidos. `marcas` son las paradas de tu viaje. */
export function MapaLinea({ linea, lista, marcas = [], mio }: { linea: number; lista: Camion[]; marcas?: string[]; mio?: string }) {
  const { s, c } = useTema(), nombres = filas(linea), van = lista.filter((x) => x.linea === linea);
  return (
    <View>
      <Text style={s.suave}>{van.length ? '' : 'Nadie comparte en esta línea ahora. '}A la izquierda van hacia {sentido(linea, 1).hacia}; a la derecha, hacia {sentido(linea, 0).hacia}.</Text>
      <View style={{ marginTop: 14 }}>
        <View style={{ position: 'absolute', left: 46, top: ALTO / 2, bottom: ALTO / 2, width: 4, backgroundColor: c.linea(linea) }} />
        {nombres.map((n) => { const yo = marcas.includes(n), d = yo ? 18 : 12; return (
          <View key={n} style={{ height: ALTO, justifyContent: 'center', paddingLeft: 92 }}>
            <View style={{ position: 'absolute', left: 48 - d / 2, top: (ALTO - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: c.linea(linea), backgroundColor: yo ? AMARILLO : c.fondo }} />
            <Text numberOfLines={1} style={{ fontSize: 15, color: c.tinta, fontWeight: yo ? '800' : '400' }}>{n}</Text>
          </View>); })}
        {van.map((x) => (
          <View key={x.id} accessibilityLabel={`Camión hacia ${sentido(linea, x.sentido).hacia}, ${x.personas} compartiendo`}
            style={{ position: 'absolute', left: x.sentido ? 2 : 60, top: yEnMapa(x) * ALTO + 6, width: 32, height: 22, borderRadius: 6, backgroundColor: x.id === mio ? AMARILLO : COLOR[linea], borderWidth: 1.5, borderColor: x.id === mio ? TINTA : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 18, height: 7, borderRadius: 2, backgroundColor: x.id === mio ? TINTA : '#fff' }} />
          </View>))}
      </View>
    </View>
  );
}
