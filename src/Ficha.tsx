import { type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { enEstacion, esAlimentadora } from './alimentadoras';
import { junto, salen, type EnVivo } from './enMapa';
import { minutos, porDonde, type Camion } from './linea';
import { numero, sentido, type Parada } from './red';
import { cuantos, dice, enParada, icono, type Reporte } from './tiposReporte';
import { AMARILLO, Boton, Chip, Etiquetas, gente, Paso, Text, TINTA, Toca, useTema } from './ui';

/** Lo que sale abajo del mapa al tocar algo. No tapa todo: el mapa se sigue moviendo. */
function Tarjeta({ linea, titulo, cerrar, children, pie }: { linea: number; titulo: string; cerrar: () => void; children: ReactNode; pie?: ReactNode }) {
  const { s, c } = useTema(), { height } = useWindowDimensions();
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: c.fondo, borderRadius: 16, borderWidth: 1, borderColor: c.raya, elevation: 6, boxShadow: '0 2px 10px #060a1e55', paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 4, paddingTop: 6 }}><Chip linea={linea} lado={28} /><Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[s.h2, { flex: 1 }]}>{titulo}</Text><Toca icono="cerrar" t="Cerrar" onPress={cerrar} /></View>
      <ScrollView style={{ maxHeight: height * 0.32 }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 4 }}>{children}</ScrollView>
      {pie}
    </View>
  );
}

export function FichaEstacion({ p, vivo, reportes, cerrar, ver, alimentadoras, ir }: { p: Parada; vivo: EnVivo; reportes: Reporte[]; cerrar: () => void; ver: (p: Parada) => void; alimentadoras: (id: string) => void; ir?: (k: 'de' | 'a', p: Parada) => void }) {
  const { s, c } = useTema(), rutas = enEstacion(p.id), cerca = junto(p), van = salen(p, vivo), dicen = enParada(reportes, p);
  const fila = { minHeight: 48, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, borderTopWidth: 1, borderColor: c.raya, paddingVertical: 6 };
  return (
    <Tarjeta linea={p.linea} titulo={p.nombre} cerrar={cerrar} pie={ir && <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 8 }}>
      <Boton centro style={{ flex: 1, minHeight: 52 }} t="Salir de aquí" onPress={() => ir('de', p)} /><Boton linea={p.linea} style={{ flex: 1, minHeight: 52 }} t="Ir aquí" onPress={() => ir('a', p)} /></View>}>
      <View style={{ paddingBottom: 8, gap: 2 }}>{!van.length && <Text style={s.txt}>Aquí termina el recorrido: solo es para bajar.</Text>}{van.map((x) => <View key={x.hacia} style={{ flexDirection: 'row', gap: 10 }}><Text style={[s.txt, { flex: 1 }]}>Hacia {x.hacia}</Text>{x.seg !== null && <Text style={[s.txt, { fontWeight: '800' }]}>{minutos(x.seg)}</Text>}</View>)}</View>
      {dicen.length > 0 && <View style={{ backgroundColor: AMARILLO, borderRadius: 8, paddingHorizontal: 10, marginBottom: 8 }}>{dicen.map(({ r, hacia }) => <Paso key={`${r.linea}|${r.sentido}|${r.tipo}`} color={TINTA} icono={icono(r.tipo)} t={dice(r.tipo)} sub={`${hacia && `Hacia ${hacia}. `}${cuantos(r)}.`} />)}</View>}
      {cerca.map((x) => <Pressable key={x.p.id} accessibilityRole="button" onPress={() => ver(x.p)} style={({ pressed }) => [fila, pressed && { opacity: 0.6 }]}><Chip linea={x.p.linea} lado={24} /><Text style={[s.txt, { flex: 1 }]}>{x.p.nombre}</Text><Text style={s.suave}>a {Math.max(1, Math.round(x.d / 10)) * 10} m</Text></Pressable>)}
      {rutas.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`${rutas.length === 1 ? '1 alimentadora' : `${rutas.length} alimentadoras`} en ${p.nombre}`} onPress={() => alimentadoras(p.id)} style={({ pressed }) => [fila, { flexWrap: 'wrap', gap: 6 }, pressed && { opacity: 0.6 }]}>{rutas.map((r) => <Chip key={r.id} linea={r.id} lado={24} />)}<Text style={[s.txt, { fontWeight: '600' }]}>{rutas.length === 1 ? 'Ver alimentadora' : 'Ver alimentadoras'}</Text></Pressable>}
    </Tarjeta>
  );
}

export function FichaCamion({ v, cerrar }: { v: Camion; cerrar: () => void }) {
  const { s } = useTema(), r = sentido(v.linea, v.sentido);
  return (
    <Tarjeta linea={esAlimentadora(v.linea) ? v.linea : numero(v.linea)} titulo={`Hacia ${r.hacia}`} cerrar={cerrar}>
      <Text style={s.txt}>{porDonde(v.metros, r.estaciones)}</Text>
      <Text style={[s.suave, { marginBottom: 6 }]}>{gente(v.personas)}</Text><Etiquetas c={v} />
    </Tarjeta>
  );
}
