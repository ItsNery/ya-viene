import { useMemo } from 'react';
import { Pressable, StyleSheet, Text as RNText, TextInput as RNTextInput, useColorScheme, View, type TextInputProps, type TextProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Camion } from './linea';
import { alimentadora, RUTAS } from './alimentadoras';
import { nombre, numero } from './red';

export const TINTA = '#111a3d', AMARILLO = '#ffdf5d';
// Fondo de cada línea (con texto blanco encima) y su versión para dibujar sobre lo oscuro.
export const COLOR: Record<number, string> = { 1: '#1c3fc4', 2: '#b8410f', 3: '#0b7a53', 4: '#7a2aa8', 5: '#0b7a53' };
const CLARO: Record<number, string> = { 1: '#a9baff', 2: '#ffb394', 3: '#7fd8b5', 4: '#dcb8ff', 5: '#7fd8b5' };
// Todas las alimentadoras van del mismo color: de un vistazo se ve si te toca una o una línea.
export const ALIM = 1000;
for (const n of [ALIM, ...RUTAS.map((r) => r.id)]) { COLOR[n] = '#a3195b'; CLARO[n] = '#ffa9cc'; }
export const PREGUNTAS = [
  { tipo: 'lleno', texto: '¿Qué tan lleno va?', op: ['Hay asientos', 'De pie, pero cabes', 'Va lleno'] },
  { tipo: 'clima', texto: '¿Cómo está el clima adentro?', op: ['Fresco', 'Normal', 'Es un horno'] },
  { tipo: 'wifi', texto: '¿Jala el wifi?', op: ['Wifi sí jala', 'Wifi no jala', 'Ni hay wifi'] },
] as const;
export const gente = (n: number) => (n === 1 ? '1 persona comparte' : `${n} personas comparten`);
export const texto = (x: unknown) => (x instanceof Error ? x.message : String(x));

export const Text = ({ style, ...p }: TextProps) => <RNText {...p} style={[{ fontFamily: 'Figtree' }, style]} />;
export const TextInput = ({ style, ...p }: TextInputProps) => <RNTextInput {...p} style={[{ fontFamily: 'Figtree' }, style]} />;

const estilos = (o: boolean) => {
  const c = { fondo: o ? '#0c1433' : '#ffffff', tinta: o ? '#eef1ff' : TINTA, suave: o ? '#b0b9e0' : '#525b80', raya: o ? '#34407a' : '#cfd6f2', linea: (n: number) => (o ? CLARO : COLOR)[n] };
  const s = StyleSheet.create({
    cabeza: { paddingHorizontal: 16, paddingBottom: 14 }, cuerpo: { padding: 16, gap: 10 },
    marca: { color: '#fff', fontSize: 24, fontWeight: '800' },
    rotulo: { color: '#fff', fontSize: 14, fontWeight: '600' },
    sel: { backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    selT: { flex: 1, color: TINTA, fontSize: 16, lineHeight: 19, fontWeight: '600' },
    contorno: { minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: '#ffffff88', paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' }, contornoT: { color: '#fff', fontSize: 16, fontWeight: '600' },
    num: { color: '#fff', fontSize: 48, lineHeight: 54, fontWeight: '800' }, det: { color: '#fff', fontSize: 17, lineHeight: 25 },
    h2: { fontSize: 22, lineHeight: 27, fontWeight: '800', color: c.tinta }, txt: { fontSize: 16, lineHeight: 23, color: c.tinta }, suave: { fontSize: 14, lineHeight: 21, color: c.suave },
    boton: { minHeight: 54, borderWidth: 1, borderColor: c.raya, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', backgroundColor: c.fondo }, botonT: { fontSize: 16, fontWeight: '600', color: c.tinta },
    fuerte: { borderWidth: 0, minHeight: 56 }, fuerteT: { color: '#fff', fontSize: 18, fontWeight: '800', textAlign: 'center' },
    fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, etiqueta: { fontSize: 14, color: c.tinta, borderWidth: 1, borderColor: c.raya, borderRadius: 5, paddingHorizontal: 9, paddingVertical: 2 }, lleno: { backgroundColor: AMARILLO, borderColor: AMARILLO, color: TINTA, fontWeight: '600' },
    aviso: { backgroundColor: AMARILLO, color: TINTA, fontSize: 16, lineHeight: 23, fontWeight: '600', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 8, overflow: 'hidden' },
    campo: { borderWidth: 1, borderColor: c.suave, borderRadius: 8, padding: 13, fontSize: 16, color: c.tinta, backgroundColor: c.fondo },
    corte: { borderTopWidth: 1, borderColor: c.raya, paddingTop: 16, marginTop: 8, gap: 10 },
    sig: { flexDirection: 'row', gap: 14, borderTopWidth: 1, borderColor: c.raya, paddingVertical: 14 }, sigN: { width: 84, fontSize: 21, lineHeight: 25, fontWeight: '800', color: c.tinta },
    tramo: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }, chip: { borderRadius: 7, alignItems: 'center', justifyContent: 'center' }, chipT: { color: '#fff', fontWeight: '800' },
    tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: c.raya, backgroundColor: c.fondo }, tab: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center' }, tabT: { fontSize: 16, fontWeight: '600', color: c.suave },
    item: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderColor: c.raya },
  });
  return { s, c, oscuro: o };
};
const DIA = estilos(false), NOCHE = estilos(true);
export const useTema = () => (useColorScheme() === 'dark' ? NOCHE : DIA);

/** Tapa lo que pasa por detrás de la hora y la batería al deslizar. */
export const Franja = ({ linea }: { linea: number }) => <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: useSafeAreaInsets().top, backgroundColor: COLOR[linea] }} />;

export function Chip({ linea: l, lado = 34 }: { linea: number; lado?: number }) {
  const { s } = useTema(), linea = numero(l), clave = alimentadora(l)?.clave;
  // Una esquina por la que pasan alimentadoras, sin decir cuál: el letrero de la parada.
  if (l === ALIM) return <View accessibilityLabel="Parada de alimentadora" style={[s.chip, { width: lado, height: lado, backgroundColor: COLOR[ALIM] }]}><Svg width={lado * 0.62} height={lado * 0.62} viewBox="0 0 20 20"><Path d="M3 5q0-3 3-3h8q3 0 3 3v10H3z" fill="#fff" /><Path d="M5 5h10v5H5z" fill={COLOR[ALIM]} /><Path d="M4 15h3v3H4zM13 15h3v3h-3z" fill="#fff" /></Svg></View>;
  return <View style={[s.chip, clave ? { minWidth: lado * 1.7, paddingHorizontal: 6 } : { width: lado }, { height: lado, backgroundColor: COLOR[linea] }]} accessibilityLabel={nombre(l)}><Text style={[s.chipT, { fontSize: lado * (clave ? 0.45 : 0.53) }]}>{clave ?? linea}</Text></View>;
}

/** Con `linea` es el botón principal, del color de esa línea. */
export function Boton({ t, onPress, linea, off, centro, style }: { t: string; onPress: () => void; linea?: number; off?: boolean; centro?: boolean; style?: object }) {
  const { s } = useTema();
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={({ pressed }) => [s.boton, linea ? [s.fuerte, { backgroundColor: COLOR[linea] }] : null, style, (pressed || off) && { opacity: 0.6 }]}>
      <Text style={linea ? s.fuerteT : [s.botonT, centro && { textAlign: 'center' }]}>{t}</Text>
    </Pressable>
  );
}

export function Etiquetas({ c }: { c: Camion }) {
  const { s } = useTema(), hay = useMemo(() => PREGUNTAS.filter((p) => c.reportes[p.tipo]), [c]);
  if (!hay.length) return null;
  return (
    <View style={s.fila}>
      {hay.map((p) => {
        const r = c.reportes[p.tipo]!, hace = p.tipo === 'lleno' ? `, hace ${Math.max(1, Math.round(r.hace / 60))} min` : '';
        return <Text key={p.tipo} style={[s.etiqueta, p.tipo === 'lleno' && r.valor === 2 && s.lleno]}>{p.op[r.valor]}{hace}</Text>;
      })}
    </View>
  );
}
