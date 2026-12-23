import { useState } from 'react';
import { Modal, Pressable, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PARADAS, paradaCercana, type Parada } from './red';
import { Boton, Chip, COLOR, Text, TextInput, texto, useTema } from './ui';
import { ubicar } from './viaje';

const plano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function Elegir({ titulo, gps, listo, cerrar }: { titulo: string; gps: boolean; listo: (p: Parada) => void; cerrar: () => void }) {
  const { s, c } = useTema(), m = useSafeAreaInsets();
  const [q, setQ] = useState(''), [aviso, setAviso] = useState(''), [va, setVa] = useState(false);
  const secciones = [1, 2, 3, 4].map((linea) => ({ linea, data: PARADAS.filter((p) => p.linea === linea && plano(p.nombre).includes(plano(q.trim()))) })).filter((x) => x.data.length);
  const cercana = async () => {
    setVa(true); setAviso('');
    try {
      const { q: p, d } = paradaCercana((await ubicar()).punto);
      if (d > 2000) setAviso(`La más cercana es ${p.nombre}, a ${Math.round(d / 1000)} km.`); else listo(p);
    } catch (x) { setAviso(texto(x)); }
    setVa(false);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={cerrar}>
      <View style={{ flex: 1, backgroundColor: c.fondo }}>
        <View style={[s.cabeza, { backgroundColor: COLOR[1], paddingTop: m.top + 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }]}>
          <Text style={[s.marca, { flex: 1 }]}>{titulo}</Text>
          <Pressable accessibilityRole="button" onPress={cerrar} style={s.contorno}><Text style={s.contornoT}>Cerrar</Text></Pressable>
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          <TextInput style={s.campo} value={q} onChangeText={setQ} placeholder="Busca una parada" placeholderTextColor={c.suave} autoCorrect={false} accessibilityLabel="Busca una parada" />
          {gps && <Boton t={va ? 'Buscando…' : 'Usar la más cercana a mí'} off={va} onPress={cercana} />}
          {!!aviso && <Text style={s.aviso}>{aviso}</Text>}
        </View>
        <SectionList contentContainerStyle={{ paddingBottom: m.bottom }} sections={secciones} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" initialNumToRender={20}
          ListEmptyComponent={<Text style={[s.txt, { padding: 16 }]}>Ninguna parada se llama así.</Text>}
          renderSectionHeader={({ section }) => <View style={[s.tramo, { paddingHorizontal: 16, backgroundColor: c.fondo }]}><Chip linea={section.linea} /><Text style={s.h2}>Línea {section.linea}</Text></View>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => listo(item)} style={s.item}><Text style={s.txt}>{item.nombre}</Text></Pressable>} />
      </View>
    </Modal>
  );
}
