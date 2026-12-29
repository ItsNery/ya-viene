import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { enEstacion } from './alimentadoras';
import { porDonde } from './linea';
import { MapaLinea } from './MapaLinea';
import { CICLO, cicloDesde, fecha, HORARIO, numero, parada, sentido } from './red';
import type { EnVivo } from './enMapa';
import { abreEn, Catalogo, Fila, type Abierta } from './Rutas';
import { cuantos, dice, icono, type Reporte } from './tiposReporte';
import { Icono } from './Icono';
import { ALIM, Boton, COLOR, Dato, Etiquetas, Franja, Paso, Text, useTema } from './ui';

/** Qué se está viendo: una línea, todas las alimentadoras o las de una estación. */
export type Vista = { linea: number; estacion?: string; q?: string };
export function Lineas({ vista, ver, abrir, vivo, conectado, reportes }: { vista: Vista; ver: (v: Vista) => void; abrir: (x: Abierta) => void; vivo: EnVivo; reportes: Reporte[]; conectado: boolean }) {
  const { linea, estacion } = vista, { s } = useTema(), arriba = useSafeAreaInsets().top, ali = linea === ALIM, lista = conectado ? vivo.lista : [];
  const dicen = reportes.filter((r) => numero(r.linea) === linea), van = lista.filter((c) => numero(c.linea) === linea), [abren, cierra] = HORARIO[linea] ?? [0, 0], p = estacion ? parada(estacion) : undefined;
  return (
    <View style={{ flex: 1 }}><ScrollView key={ali ? `a${estacion}` : 'l'} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 70 }}>
      <View style={[s.cabeza, { backgroundColor: COLOR[linea], paddingTop: arriba + 14, gap: 12 }]}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[1, 2, 3, 4, ALIM].map((n) => { const si = n === linea, color = si ? COLOR[n] : '#fff'; return (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={n === ALIM ? 'Alimentadoras' : `Línea ${n}`} accessibilityState={{ selected: si }} onPress={() => ver({ linea: n })}
              style={{ flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: si ? '#fff' : '#00000030' }}>
              {n === ALIM ? <Icono n="camion" lado={25} color={color} /> : <Text style={{ fontSize: 20, fontWeight: '800', color }}>{n}</Text>}
            </Pressable>); })}
        </View>
        <Text style={s.marca}>{ali ? 'Alimentadoras' : `Línea ${linea}`}</Text>
        <Text style={[s.det, { marginTop: -10 }]}>{ali ? p ? `Las que salen de ${p.nombre}, en la Línea\u00a0${p.linea}.` : 'Las rutas que te acercan a las líneas, entre el tráfico.' : <>{sentido(linea, 1).hacia} a {sentido(linea, 0).hacia}{linea !== 3 ? '' : CICLO ? ', y ciclo de Alpha a 16 de Septiembre' : ' y a Alpha'}</>}</Text>
        {!ali && <View style={[s.fila, { marginTop: -4 }]}><Dato cabeza icono="reloj" t={`${abren}:00 a ${cierra}:00`} />{conectado && <Dato cabeza icono="senal" t={van.length ? `${van.length} ${van.length === 1 ? 'camión compartido' : 'camiones compartidos'}` : 'Nadie comparte ahora'} />}</View>}
      </View>
      <View style={s.cuerpo}>
        {!conectado && <Text style={s.aviso}>No hay conexión para ver los camiones.</Text>}
        {ali ? p ? <View>{enEstacion(p.id).map((r) => <Fila key={r.id} r={r} x={abreEn(r, [p.lat, p.lon])} {...{ vivo, abrir }} />)}<Boton centro style={{ marginTop: 14 }} t="Ver todas las alimentadoras" onPress={() => ver({ linea: ALIM })} /></View> : <Catalogo q={vista.q ?? ''} setQ={(q) => ver({ linea: ALIM, q })} {...{ vivo, abrir }} /> : <>
        {van.length > 0 && <View style={{ marginBottom: 8 }}>
          {van.map((c) => <Paso key={c.id} icono="camion" t={`Hacia ${sentido(c.linea, c.sentido).hacia}`} sub={`${porDonde(c.metros, sentido(c.linea, c.sentido).estaciones)}.${c.personas > 1 ? ` ${c.personas} comparten.` : ''}`}><Etiquetas c={c} /></Paso>)}</View>}
        {dicen.length > 0 && <View style={{ marginBottom: 8 }}><Text style={s.h2}>Reportes de la gente</Text>
          {dicen.map((r) => <Paso key={`${r.linea}|${r.sentido}|${r.estacion}|${r.tipo}`} icono={icono(r.tipo)} t={dice(r.tipo)} sub={`${r.tipo === 'trafico' ? 'Cerca de' : 'En'} ${r.estacion}, hacia ${sentido(r.linea, r.sentido).hacia}. ${cuantos(r)}.`} />)}</View>}
        {linea === 3 && !CICLO && cicloDesde() < Infinity && <Text style={[s.txt, { marginBottom: 14 }]}>Desde el {fecha(cicloDesde())}, el servicio a Alpha saldrá de 16 de Septiembre y ya no de Valsequillo.</Text>}
        <MapaLinea linea={linea} lista={lista} alEstacion={(e) => ver({ linea: ALIM, estacion: e })} /></>}
      </View>
    </ScrollView><Franja linea={linea} /></View>
  );
}
