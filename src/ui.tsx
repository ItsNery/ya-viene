import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Camion } from './linea';

export const AZUL = '#1c3fc4', TINTA = '#111a3d', AMARILLO = '#ffdf5d';
export const COLOR: Record<number, string> = { 1: '#1c3fc4', 2: '#b8410f', 3: '#0b7a53', 4: '#7a2aa8' };
export const PREGUNTAS = [
  { tipo: 'lleno', texto: '¿Qué tan lleno va?', op: ['Hay asientos', 'De pie, pero cabes', 'Va lleno'] },
  { tipo: 'clima', texto: '¿Cómo está el clima adentro?', op: ['Fresco', 'Normal', 'Es un horno'] },
  { tipo: 'wifi', texto: '¿Jala el wifi?', op: ['Wifi sí jala', 'Wifi no jala'] },
] as const;
export const gente = (n: number) => (n === 1 ? '1 persona comparte' : `${n} personas comparten`);
export const texto = (x: unknown) => (x instanceof Error ? x.message : String(x));

export function Chip({ linea }: { linea: number }) {
  return <View style={[s.chip, { backgroundColor: COLOR[linea] }]} accessibilityLabel={`Línea ${linea}`}><Text style={s.chipT}>{linea}</Text></View>;
}

export function Boton({ t, onPress, fuerte, off }: { t: string; onPress: () => void; fuerte?: boolean; off?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={({ pressed }) => [s.boton, fuerte && s.fuerte, (pressed || off) && { opacity: 0.6 }]}>
      <Text style={[s.botonT, fuerte && { color: '#fff', textAlign: 'center' }]}>{t}</Text>
    </Pressable>
  );
}

export function Etiquetas({ c }: { c: Camion }) {
  return (
    <View style={s.fila}>
      {PREGUNTAS.map((p) => {
        const r = c.reportes[p.tipo];
        if (!r) return null;
        const hace = p.tipo === 'lleno' ? `, hace ${Math.max(1, Math.round(r.hace / 60))} min` : '';
        return <Text key={p.tipo} style={[s.etiqueta, p.tipo === 'lleno' && r.valor === 2 && s.lleno]}>{p.op[r.valor]}{hace}</Text>;
      })}
    </View>
  );
}

export const s = StyleSheet.create({
  cabeza: { backgroundColor: AZUL, padding: 20 }, cuerpo: { padding: 20, gap: 10 },
  marca: { color: '#fff', fontSize: 20, fontWeight: '800' }, ruta: { flexDirection: 'row', gap: 10, marginTop: 16 },
  sel: { flex: 1, backgroundColor: '#fff', borderRadius: 8, padding: 12, minHeight: 64 }, selL: { color: '#525b80', fontSize: 14 }, selT: { color: TINTA, fontSize: 16, fontWeight: '700' },
  num: { color: '#fff', fontSize: 56, fontWeight: '800', lineHeight: 64 }, det: { color: '#fff', fontSize: 17, lineHeight: 24 }, tiraT: { color: '#fff', fontSize: 14, lineHeight: 19 },
  rotulo: { color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 18 },
  lugar: { minHeight: 48, borderRadius: 8, borderWidth: 1.5, borderColor: '#ffffffb0', paddingHorizontal: 14, justifyContent: 'center' }, lugarT: { color: '#fff', fontSize: 16, fontWeight: '700' },
  h2: { fontSize: 21, fontWeight: '800', color: TINTA }, txt: { fontSize: 16, lineHeight: 23, color: TINTA }, suave: { fontSize: 14, lineHeight: 20, color: '#525b80' },
  boton: { minHeight: 52, borderWidth: 1, borderColor: '#cfd6f2', borderRadius: 8, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: '#fff' }, botonT: { fontSize: 17, fontWeight: '600', color: TINTA },
  fuerte: { backgroundColor: AZUL, borderColor: AZUL, minHeight: 58 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, etiqueta: { fontSize: 14, color: TINTA, borderWidth: 1, borderColor: '#cfd6f2', borderRadius: 5, paddingHorizontal: 9, paddingVertical: 3 }, lleno: { backgroundColor: AMARILLO, borderColor: AMARILLO, fontWeight: '700' },
  aviso: { backgroundColor: AMARILLO, color: TINTA, fontSize: 16, fontWeight: '600', padding: 13, borderRadius: 8, overflow: 'hidden' },
  campo: { borderWidth: 1, borderColor: '#8d97c4', borderRadius: 8, padding: 14, fontSize: 16, color: TINTA }, fin: { gap: 10, marginBottom: 16 },
  sig: { flexDirection: 'row', gap: 14, borderTopWidth: 1, borderColor: '#cfd6f2', paddingVertical: 14 }, sigN: { width: 84, fontSize: 20, fontWeight: '800', color: TINTA },
  tramo: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8 }, chip: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, chipT: { color: '#fff', fontSize: 18, fontWeight: '800' },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: '#cfd6f2', backgroundColor: '#fff' }, tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' }, tabT: { fontSize: 16, fontWeight: '600', color: '#525b80' },
  item: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 20, borderBottomWidth: 1, borderColor: '#e6eafa' },
});
