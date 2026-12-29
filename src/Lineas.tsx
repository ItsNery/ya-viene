import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { porDonde, type Camion } from './linea';
import { MapaLinea } from './MapaLinea';
import { CICLO, HORARIO, numero, sentido } from './red';
import { cuantos, dice, type Reporte } from './tiposReporte';
import { COLOR, Etiquetas, Franja, gente, Text, useTema } from './ui';

export function Lineas({ lista, conectado, reportes }: { reportes: Reporte[]; lista: Camion[]; conectado: boolean }) {
  const [linea, setLinea] = useState(1), { s } = useTema(), arriba = useSafeAreaInsets().top;
  const dicen = reportes.filter((r) => numero(r.linea) === linea), van = lista.filter((c) => numero(c.linea) === linea), [abre, cierra] = HORARIO[linea];
  return (
    <View style={{ flex: 1 }}><ScrollView contentContainerStyle={{ paddingBottom: 70 }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[linea], paddingTop: arriba + 16, gap: 14 }]}>
        <Text style={s.marca}>Líneas</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[1, 2, 3, 4].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Línea ${n}`} accessibilityState={{ selected: n === linea }} onPress={() => setLinea(n)}
              style={[s.contorno, { flex: 1, minHeight: 50 }, n === linea && { backgroundColor: '#fff' }]}>
              <Text style={[s.contornoT, { fontSize: 20, fontWeight: '800' }, n === linea && { color: COLOR[n] }]}>{n}</Text>
            </Pressable>))}
        </View>
        <Text style={s.det}>{sentido(linea, 1).hacia} a {sentido(linea, 0).hacia}{linea !== 3 ? '' : CICLO ? ', y ciclo de Alpha a 16 de Septiembre' : ' y a Alpha'}. Servicio de {abre}:00 a {cierra}:00.</Text>
      </View>
      <View style={s.cuerpo}>
        {!conectado && <Text style={s.aviso}>No hay conexión para ver los camiones.</Text>}
        {van.length > 0 && <View style={{ marginBottom: 14 }}><Text style={[s.h2, { marginBottom: 12 }]}>Camiones compartidos</Text>
          {van.map((c) => <View key={c.id} style={[s.sig, { flexDirection: 'column', gap: 6 }]}>
            <Text style={[s.txt, { fontWeight: '800' }]}>Hacia {sentido(c.linea, c.sentido).hacia}</Text>
            <Text style={s.suave}>{porDonde(c.metros, sentido(c.linea, c.sentido).estaciones)}. {gente(c.personas)}.</Text><Etiquetas c={c} /></View>)}</View>}
        {dicen.length > 0 && <View style={{ marginBottom: 14 }}><Text style={[s.h2, { marginBottom: 12 }]}>Reportes de la gente</Text>
          {dicen.map((r) => <View key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`} style={[s.sig, { flexDirection: 'column', gap: 6 }]}>
            <Text style={[s.txt, { fontWeight: '800' }]}>{dice(r.tipo)}</Text><Text style={s.suave}>{r.tipo === 'trafico' ? 'Cerca de' : 'En'} {r.estacion}, hacia {sentido(r.linea, r.sentido).hacia}. {cuantos(r)}.</Text></View>)}</View>}
        {linea === 3 && !CICLO && <Text style={[s.txt, { marginBottom: 14 }]}>RUTA pospuso el cambio del 30 de diciembre: el servicio a Alpha sigue saliendo de Valsequillo hasta nuevo aviso.</Text>}
        <Text style={s.h2}>Línea {linea} en este momento</Text>
        <MapaLinea linea={linea} lista={lista} />
      </View>
    </ScrollView><Franja linea={linea} /></View>
  );
}
