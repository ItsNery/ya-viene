import { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput as RNTextInput, useColorScheme, View, type TextInputProps, type TextProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Camion } from './linea';
import { alimentadora, RUTAS } from './alimentadoras';
import { Icono, type NombreIcono } from './Icono';
import { nombre, numero } from './red';

export const TINTA = '#111a3d', AMARILLO = '#ffdf5d';
// Fondo de cada línea (con texto blanco encima) y su versión para dibujar sobre lo oscuro.
export const COLOR: Record<number, string> = { 1: '#1c3fc4', 2: '#b8410f', 3: '#0b7a53', 4: '#7a2aa8', 5: '#0b7a53' };
const CLARO: Record<number, string> = { 1: '#a9baff', 2: '#ffb394', 3: '#7fd8b5', 4: '#dcb8ff', 5: '#7fd8b5' };
// Todas las alimentadoras van del mismo color: de un vistazo se ve si te toca una o una línea.
export const ALIM = 1000;
for (const n of [ALIM, ...RUTAS.map((r) => r.id)]) { COLOR[n] = '#a3195b'; CLARO[n] = '#ffa9cc'; }
export const PREGUNTAS = [
  { tipo: 'lleno', texto: '¿Qué tan lleno va?', op: ['Hay asientos', 'De pie, pero cabes', 'Va lleno'], iconos: ['asiento', 'depie', 'gente'] },
  { tipo: 'clima', texto: '¿Cómo está el clima adentro?', op: ['Fresco', 'Normal', 'Es un horno'], iconos: ['fresco', 'normal', 'horno'] },
  { tipo: 'wifi', texto: '¿Jala el wifi?', op: ['Wifi sí jala', 'Wifi no jala', 'Ni hay wifi'], iconos: ['wifi', 'sinwifi', 'nopara'] },
] as const;
export const gente = (n: number) => (n === 1 ? '1 persona comparte' : `${n} personas comparten`);
export const texto = (x: unknown) => (x instanceof Error ? x.message : String(x));

export const Text = ({ style, ...p }: TextProps) => <RNText {...p} style={[{ fontFamily: 'Figtree' }, style]} />;
export const TextInput = ({ style, ...p }: TextInputProps) => <RNTextInput {...p} style={[{ fontFamily: 'Figtree' }, style]} />;

const estilos = (o: boolean) => {
  const c = { fondo: o ? '#0c1433' : '#ffffff', tinta: o ? '#eef1ff' : TINTA, suave: o ? '#b0b9e0' : '#525b80', raya: o ? '#2a3566' : '#e0e5f5', tenue: o ? '#1b2550' : '#eef0f7', linea: (n: number) => (o ? CLARO : COLOR)[n] };
  const s = StyleSheet.create({
    cabeza: { paddingHorizontal: 16, paddingBottom: 12 }, cuerpo: { padding: 16, gap: 8 },
    marca: { color: '#fff', fontSize: 24, fontWeight: '800' },
    rotulo: { color: '#fff', fontSize: 14, fontWeight: '600' },
    campos: { flex: 1, backgroundColor: '#fff', borderRadius: 12 }, sel: { paddingHorizontal: 12, paddingVertical: 6, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
    selT: { flex: 1, color: TINTA, fontSize: 17, lineHeight: 20, fontWeight: '600' },
    toca: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    pill: { minHeight: 40, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 5 }, pillT: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
    dato: { minHeight: 26, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 5 }, datoT: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
    loseta: { flexGrow: 1, flexBasis: '30%', minHeight: 96, borderRadius: 12, backgroundColor: c.tenue, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 8 }, losetaT: { fontSize: 14, lineHeight: 17, fontWeight: '600', color: c.tinta, textAlign: 'center' },
        num: { color: '#fff', fontSize: 56, lineHeight: 60, letterSpacing: -1.2, fontWeight: '800' }, det: { color: '#fff', fontSize: 17, lineHeight: 25 },
    h2: { fontSize: 19, lineHeight: 24, fontWeight: '800', color: c.tinta }, txt: { fontSize: 16, lineHeight: 23, color: c.tinta }, suave: { fontSize: 14, lineHeight: 21, color: c.suave },
    boton: { minHeight: 48, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.tenue }, botonT: { fontSize: 16, fontWeight: '600', color: c.tinta },
    fuerte: { minHeight: 56, justifyContent: 'center' }, fuerteT: { color: '#fff', fontSize: 18, fontWeight: '800', textAlign: 'center' },
    fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
    aviso: { backgroundColor: AMARILLO, color: TINTA, fontSize: 16, lineHeight: 23, fontWeight: '600', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, overflow: 'hidden' },
    campo: { borderWidth: 1, borderColor: c.suave, borderRadius: 12, padding: 13, fontSize: 16, color: c.tinta, backgroundColor: c.fondo },
    corte: { borderTopWidth: 1, borderColor: c.raya, paddingTop: 14, marginTop: 8, gap: 10 },
    paso: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 50, paddingVertical: 5 }, pasoT: { fontSize: 16, lineHeight: 20, fontWeight: '600', color: c.tinta }, der: { fontSize: 16, fontWeight: '800', color: c.tinta },
    tramo: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }, chip: { borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, chipT: { color: '#fff', fontWeight: '800' },
    tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: c.raya, backgroundColor: c.fondo }, tab: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 2 }, tabT: { fontSize: 13, fontWeight: '600', color: c.suave },
    item: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderColor: c.raya },
  });
  return { s, c, oscuro: o };
};
const DIA = estilos(false), NOCHE = estilos(true);
export const useTema = () => (useColorScheme() === 'dark' ? NOCHE : DIA);

/** Tapa lo que pasa por detrás de la hora y la batería al deslizar. */
export const Franja = ({ linea }: { linea: number }) => <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: useSafeAreaInsets().top, backgroundColor: COLOR[linea] }} />;

export function Chip({ linea: l, lado = 34, aro }: { linea: number; lado?: number; aro?: boolean }) {
  const { s } = useTema(), linea = numero(l), clave = alimentadora(l)?.clave;
  // Una esquina por la que pasan alimentadoras, sin decir cuál: el letrero de la parada.
  if (l === ALIM) return <View accessibilityLabel="Parada de alimentadora" style={[s.chip, { width: lado, height: lado, backgroundColor: COLOR[ALIM] }]}><Svg width={lado * 0.62} height={lado * 0.62} viewBox="0 0 20 20"><Path d="M3 5q0-3 3-3h8q3 0 3 3v10H3z" fill="#fff" /><Path d="M5 5h10v5H5z" fill={COLOR[ALIM]} /><Path d="M4 15h3v3H4zM13 15h3v3h-3z" fill="#fff" /></Svg></View>;
  return <View style={[s.chip, clave ? { minWidth: lado * 1.6, paddingHorizontal: 5 } : { width: lado }, aro && { borderWidth: 1, borderColor: '#ffffffaa' }, { height: lado, backgroundColor: COLOR[linea] }]} accessibilityLabel={nombre(l)}><Text style={[s.chipT, { fontSize: lado * (clave ? 0.45 : 0.53) }]}>{clave ?? linea}</Text></View>;
}

/** Con `linea` es el botón principal, del color de esa línea. */
export function Boton({ t, onPress, linea, off, centro, icono, style }: { t: string; onPress: () => void; linea?: number; off?: boolean; centro?: boolean; icono?: NombreIcono; style?: object }) {
  const { s, c } = useTema();
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={({ pressed }) => [s.boton, linea ? [s.fuerte, { backgroundColor: COLOR[linea] }] : centro && { justifyContent: 'center' }, style, (pressed || off) && { opacity: 0.6 }]}>
      {icono && <Icono n={icono} lado={20} color={linea ? '#fff' : c.tinta} />}
      <Text style={linea ? s.fuerteT : [s.botonT, { flexShrink: 1 }, centro && { textAlign: 'center' }]}>{t}</Text>
    </Pressable>
  );
}

/** Solo un icono. `t` es lo que dice el lector de pantalla. */
export function Toca({ icono, t, onPress, color, lleno, off, style }: { icono: NombreIcono; t: string; onPress: () => void; color?: string; lleno?: boolean; off?: boolean; style?: object }) {
  const { s, c } = useTema();
  return <Pressable accessibilityRole="button" accessibilityLabel={t} disabled={off} hitSlop={4} onPress={onPress} style={({ pressed }) => [s.toca, style, pressed && { opacity: 0.6 }]}><Icono n={icono} lado={24} color={color ?? c.tinta} lleno={lleno} /></Pressable>;
}

/** Opción corta que se toca. En la cabeza va sobre el color de la línea; elegida, en blanco. */
export function Pill({ t, icono, children, si, linea, cabeza, a11y, onPress, onLongPress }: { t?: string; icono?: NombreIcono; children?: ReactNode; si?: boolean; linea: number; cabeza?: boolean; a11y?: string; onPress: () => void; onLongPress?: () => void }) {
  const { s, c } = useTema(), color = cabeza ? (si ? COLOR[linea] : '#fff') : si ? '#fff' : c.tinta;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ selected: !!si }} hitSlop={2} onPress={onPress} onLongPress={onLongPress}
      style={({ pressed }) => [s.pill, { backgroundColor: cabeza ? (si ? '#fff' : '#00000030') : si ? COLOR[linea] : c.tenue }, pressed && { opacity: 0.6 }]}>
      {icono && <Icono n={icono} lado={19} color={color} />}{children}{!!t && <Text style={[s.pillT, { color }]}>{t}</Text>}
    </Pressable>
  );
}

/** Un dato suelto: no se toca. */
export function Dato({ t, icono, cabeza, resalta }: { t: string; icono?: NombreIcono; cabeza?: boolean; resalta?: boolean }) {
  const { s, c } = useTema(), color = resalta ? TINTA : cabeza ? '#fff' : c.tinta;
  return <View style={[s.dato, { backgroundColor: resalta ? AMARILLO : cabeza ? '#00000038' : c.tenue }]}>{icono && <Icono n={icono} lado={15} color={color} />}<Text style={[s.datoT, { color }]}>{t}</Text></View>;
}

/** Respuesta con dibujo y texto, tres por renglón. */
export function Loseta({ t, icono, off, onPress }: { t: string; icono: NombreIcono; off?: boolean; onPress: () => void }) {
  const { s, c } = useTema();
  return <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={({ pressed }) => [s.loseta, (pressed || off) && { opacity: 0.6 }]}><Icono n={icono} lado={28} color={c.tinta} /><Text style={s.losetaT}>{t}</Text></Pressable>;
}

/** De dónde a dónde, en un bloque, con el botón para voltearlos. */
export function Campos({ filas, voltear, volteaA11y }: { filas: { icono: NombreIcono; t: string; a11y: string; linea?: number; onPress: () => void }[]; voltear?: () => void; volteaA11y?: string }) {
  const { s } = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={s.campos}>{filas.map((f, i) => (
        <Pressable key={f.icono} accessibilityRole="button" accessibilityLabel={f.a11y} onPress={f.onPress} style={({ pressed }) => [s.sel, i > 0 && { borderTopWidth: 1, borderColor: '#e0e5f5' }, pressed && { opacity: 0.6 }]}>
          <Icono n={f.icono} lado={18} color="#525b80" /><Text style={s.selT} numberOfLines={2}>{f.t}</Text>{f.linea !== undefined && <Chip linea={f.linea} lado={22} />}</Pressable>))}</View>
      {voltear && <Toca icono="voltear" t={volteaA11y!} color="#fff" onPress={voltear} style={{ marginRight: -10, marginLeft: 2 }} />}
    </View>
  );
}

/** Sube desde abajo. Se cierra con la X, tocando afuera o con el botón de regresar. */
export function Hoja({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const { s, c } = useTema(), m = useSafeAreaInsets();
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={cerrar}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: m.top + 40 }}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={cerrar} style={[StyleSheet.absoluteFill, { backgroundColor: '#060a1ea6' }]} />
        <View style={{ flexShrink: 1, backgroundColor: c.fondo, borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6, paddingTop: 10 }}><Text accessibilityRole="header" style={[s.h2, { flex: 1, fontSize: 21, lineHeight: 26 }]}>{titulo}</Text><Toca icono="cerrar" t="Cerrar" onPress={cerrar} /></View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: m.bottom + 16, gap: 12 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Cómo va el camión por dentro, según quien va arriba. */
export function Etiquetas({ c, cabeza }: { c: Camion; cabeza?: boolean }) {
  const { s } = useTema(), hay = PREGUNTAS.filter((p) => c.reportes[p.tipo]);
  if (!hay.length) return null;
  const datos = hay.map((p) => { const r = c.reportes[p.tipo]!; return <Dato key={p.tipo} cabeza={cabeza} icono={p.iconos[r.valor]} resalta={p.tipo === 'lleno' && r.valor === 2} t={`${p.op[r.valor]}${p.tipo === 'lleno' ? `, hace ${Math.max(1, Math.round(r.hace / 60))} min` : ''}`} />; });
  return cabeza ? <>{datos}</> : <View style={s.fila}>{datos}</View>;
}

/** Un paso del viaje o un renglón de camión: qué es, a la izquierda; cuánto, a la derecha. */
export function Paso({ linea, icono, t, sub, der, color, children }: { linea?: number; icono?: NombreIcono; t: string; sub?: string; der?: string; color?: string; children?: ReactNode }) {
  const { s, c } = useTema(), x = color ? { color } : null;
  return (
    <View style={s.paso}>
      {linea !== undefined ? <Chip linea={linea} lado={26} /> : icono && <View style={{ width: 26, alignItems: 'center' }}><Icono n={icono} color={color ?? c.suave} /></View>}
      <View style={{ flex: 1, gap: 3 }}><Text style={[s.pasoT, x]}>{t}</Text>{!!sub && <Text style={[s.suave, { lineHeight: 19 }, x]}>{sub}</Text>}{children}</View>
      {!!der && <Text style={[s.der, x]}>{der}</Text>}
    </View>
  );
}

/** Algo que la app te cuenta: un cambio en el servicio o una versión nueva. */
export function Nota({ icono, titulo, detalle, cerrar, cierra, children }: { icono: NombreIcono; titulo: string; detalle: string; cerrar: () => void; cierra: string; children?: ReactNode }) {
  const { s, c } = useTema();
  return (
    <View style={{ flexDirection: 'row', gap: 12, backgroundColor: c.tenue, borderRadius: 12, padding: 12, paddingRight: 4, marginBottom: 4 }}>
      <Icono n={icono} color={c.tinta} /><View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}><Text style={s.pasoT}>{titulo}</Text><Text style={s.suave}>{detalle}</Text>{children}</View>
      <Toca icono="cerrar" t={cierra} onPress={cerrar} style={{ marginTop: -10 }} /></View>
  );
}
