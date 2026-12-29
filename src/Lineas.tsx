import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { enEstacion } from './alimentadoras';
import { porDonde, type Camion } from './linea';
import { MapaLinea } from './MapaLinea';
import { CICLO, HORARIO, numero, parada, sentido } from './red';
import { abreEn, Catalogo, Fila, type Abierta, type EnVivo } from './Rutas';
import { cuantos, dice, type Reporte } from './tiposReporte';
import { ALIM, Boton, COLOR, Etiquetas, Franja, gente, Text, useTema } from './ui';

/** Qué se está viendo: una línea, todas las alimentadoras o las de una estación. */
export type Vista = { linea: number; estacion?: string; q?: string };
export function Lineas({ vista, ver, abrir, vivo, conectado, reportes }: { vista: Vista; ver: (v: Vista) => void; abrir: (x: Abierta) => void; vivo: EnVivo; reportes: Reporte[]; conectado: boolean }) {
  const { linea, estacion } = vista, { s } = useTema(), arriba = useSafeAreaInsets().top, ali = linea === ALIM, lista = conectado ? vivo.lista : [];
  const dicen = reportes.filter((r) => numero(r.linea) === linea), van = lista.filter((c) => numero(c.linea) === linea), [abren, cierra] = HORARIO[linea] ?? [0, 0], p = estacion ? parada(estacion) : undefined;
  return (
    <View style={{ flex: 1 }}><ScrollView key={ali ? `a${estacion}` : 'l'} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 70 }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[linea], paddingTop: arriba + 16, gap: 14 }]}>
        <Text style={s.marca}>Líneas</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[1, 2, 3, 4].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Línea ${n}`} accessibilityState={{ selected: n === linea }} onPress={() => ver({ linea: n })}
              style={[s.contorno, { flex: 1, minHeight: 50 }, n === linea && { backgroundColor: '#fff' }]}>
              <Text style={[s.contornoT, { fontSize: 20, fontWeight: '800' }, n === linea && { color: COLOR[n] }]}>{n}</Text>
            </Pressable>))}
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: ali }} onPress={() => ver({ linea: ALIM })} style={[s.contorno, { minHeight: 48, marginTop: -6 }, ali && { backgroundColor: '#fff' }]}>
          <Text style={[s.contornoT, { fontWeight: '800' }, ali && { color: COLOR[ALIM] }]}>Alimentadoras</Text></Pressable>
        <Text style={s.det}>{ali ? p ? `Las que salen de ${p.nombre}, en la Línea ${p.linea}.` : 'Las rutas que te acercan a las líneas, entre el tráfico.' : <>{sentido(linea, 1).hacia} a {sentido(linea, 0).hacia}{linea !== 3 ? '' : CICLO ? ', y ciclo de Alpha a 16 de Septiembre' : ' y a Alpha'}. Servicio de {abren}:00 a {cierra}:00.</>}</Text>
      </View>
      <View style={s.cuerpo}>
        {!conectado && <Text style={s.aviso}>No hay conexión para ver los camiones.</Text>}
        {ali ? p ? <View>{enEstacion(p.id).map((r) => <Fila key={r.id} r={r} x={abreEn(r, [p.lat, p.lon])} {...{ vivo, abrir }} />)}<Boton centro style={{ marginTop: 14 }} t="Ver todas las alimentadoras" onPress={() => ver({ linea: ALIM })} /></View> : <Catalogo q={vista.q ?? ''} setQ={(q) => ver({ linea: ALIM, q })} {...{ vivo, abrir }} /> : <>
        {van.length > 0 && <View style={{ marginBottom: 14 }}><Text style={[s.h2, { marginBottom: 12 }]}>Camiones compartidos</Text>
          {van.map((c) => <View key={c.id} style={[s.sig, { flexDirection: 'column', gap: 6 }]}>
            <Text style={[s.txt, { fontWeight: '800' }]}>Hacia {sentido(c.linea, c.sentido).hacia}</Text>
            <Text style={s.suave}>{porDonde(c.metros, sentido(c.linea, c.sentido).estaciones)}. {gente(c.personas)}.</Text><Etiquetas c={c} /></View>)}</View>}
        {dicen.length > 0 && <View style={{ marginBottom: 14 }}><Text style={[s.h2, { marginBottom: 12 }]}>Reportes de la gente</Text>
          {dicen.map((r) => <View key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`} style={[s.sig, { flexDirection: 'column', gap: 6 }]}>
            <Text style={[s.txt, { fontWeight: '800' }]}>{dice(r.tipo)}</Text><Text style={s.suave}>{r.tipo === 'trafico' ? 'Cerca de' : 'En'} {r.estacion}, hacia {sentido(r.linea, r.sentido).hacia}. {cuantos(r)}.</Text></View>)}</View>}
        {linea === 3 && !CICLO && <Text style={[s.txt, { marginBottom: 14 }]}>Desde el 30 de diciembre, el servicio a Alpha saldrá de 16 de Septiembre y ya no de Valsequillo.</Text>}
        <Text style={s.h2}>Línea {linea} en este momento</Text>
        <MapaLinea linea={linea} lista={lista} alEstacion={(e) => ver({ linea: ALIM, estacion: e })} /></>}
      </View>
    </ScrollView><Franja linea={linea} /></View>
  );
}
