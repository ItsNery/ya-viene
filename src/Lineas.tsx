import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { masCercana, type Camion } from './linea';
import { sentido } from './red';
import { Boton, Chip, COLOR, Etiquetas, gente, s } from './ui';

export function Lineas({ lista, conectado }: { lista: Camion[]; conectado: boolean }) {
  const [linea, setLinea] = useState(1), [lado, setLado] = useState<0 | 1>(0);
  const x = sentido(linea, lado), van = lista.filter((c) => c.linea === linea && c.sentido === lado);
  return (
    <ScrollView contentContainerStyle={s.cuerpo}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 3, 4].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Línea ${n}`} accessibilityState={{ selected: n === linea }} onPress={() => setLinea(n)}
            style={{ flex: 1, minHeight: 56, borderRadius: 8, borderWidth: 2, borderColor: COLOR[n], backgroundColor: n === linea ? COLOR[n] : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: n === linea ? '#fff' : COLOR[n] }}>{n}</Text>
          </Pressable>))}
      </View>
      <View style={[s.tramo, { marginTop: 8 }]}><Chip linea={linea} /><Text style={[s.h2, { flex: 1 }]}>Hacia {x.hacia}</Text></View>
      <Boton t={`Ver hacia ${sentido(linea, lado ? 0 : 1).hacia}`} onPress={() => setLado(lado ? 0 : 1)} />
      <Text style={s.suave}>{!conectado ? 'No hay conexión con el servidor.' : van.length ? `${van.length === 1 ? '1 camión compartido' : `${van.length} camiones compartidos`} en este sentido. Puede haber más sin compartir.` : 'Nadie comparte en este sentido ahora.'}</Text>
      <View>
        {x.estaciones.map((e, i) => (
          <View key={e.nombre} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ width: 16, alignItems: 'center' }}>
              <View style={{ position: 'absolute', width: 4, top: i ? 0 : 18, bottom: i === x.estaciones.length - 1 ? undefined : 0, height: i === x.estaciones.length - 1 ? 18 : undefined, backgroundColor: COLOR[linea] }} />
              <View style={{ marginTop: 11, width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: COLOR[linea], backgroundColor: '#fff' }} />
            </View>
            <View style={{ flex: 1, minHeight: 38, paddingVertical: 6 }}>
              <Text style={s.txt}>{e.nombre}</Text>
              {van.filter((c) => masCercana(c.metros, x.estaciones) === e).map((c) => (
                <View key={c.id} style={{ backgroundColor: '#eef1fd', borderRadius: 8, padding: 10, marginVertical: 6, gap: 6 }}>
                  <Text style={[s.txt, { fontWeight: '700' }]}>Aquí va un camión. {gente(c.personas)}.</Text><Etiquetas c={c} />
                </View>))}
            </View>
          </View>))}
      </View>
    </ScrollView>
  );
}
