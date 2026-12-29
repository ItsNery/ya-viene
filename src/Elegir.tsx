import { useMemo, useState } from 'react';
import { Modal, Pressable, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ALIM, buscarEsquinas, cercana as masCercana } from './combinar';
import { PARADAS, type Parada } from './red';
import { Icono } from './Icono';
import { Boton, Chip, COLOR, Text, TextInput, texto, Toca, useTema } from './ui';
import { ubicar } from './viaje';

const plano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

type Guardado = { icono: 'casa' | 'trabajo'; t: string; parada?: Parada; cambiar: () => void };
export function Elegir({ titulo, gps, lugares, listo, cerrar }: { titulo: string; gps: boolean; lugares?: Guardado[]; listo: (p: Parada) => void; cerrar: () => void }) {
  const { s, c } = useTema(), m = useSafeAreaInsets();
  const [q, setQ] = useState(''), [aviso, setAviso] = useState(''), [va, setVa] = useState(false);
  const secciones = [1, 2, 3, 4].map((linea) => ({ linea, data: PARADAS.filter((p) => p.linea === linea && plano(p.nombre).includes(plano(q.trim()))).map((p) => ({ parada: p, titulo: p.nombre, detalle: '' })) })).filter((x) => x.data.length);
  const esquinas = useMemo(() => buscarEsquinas(q), [q]);
  if (esquinas.length) secciones.push({ linea: ALIM, data: esquinas });
  const cercana = async () => {
    setVa(true); setAviso('');
    try {
      const { q: p, d } = masCercana((await ubicar()).punto);
      if (d > 2000) setAviso(`La más cercana es ${p.nombre}, a ${Math.round(d / 1000)} km.`); else listo(p);
    } catch (x) { setAviso(texto(x)); }
    setVa(false);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={cerrar}>
      <View style={{ flex: 1, backgroundColor: c.fondo }}>
        <View style={[s.cabeza, { backgroundColor: COLOR[1], paddingTop: m.top + 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }]}>
          <Text style={[s.marca, { flex: 1 }]}>{titulo}</Text>
          <Toca icono="cerrar" t="Cerrar" color="#fff" onPress={cerrar} style={{ marginRight: -10 }} />
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          <TextInput style={s.campo} value={q} onChangeText={setQ} placeholder="Estación, colonia o calle" placeholderTextColor={c.suave} autoCorrect={false} accessibilityLabel="Busca una estación, colonia o calle" />
          {gps && <Boton icono="aqui" t={va ? 'Buscando…' : 'Usar la más cercana a mí'} off={va} onPress={cercana} />}
          {!q.trim() && lugares?.map((l) => (
            <View key={l.icono} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable accessibilityRole="button" onPress={() => (l.parada ? listo(l.parada) : l.cambiar())} style={[s.paso, { flex: 1 }]}><Icono n={l.icono} color={c.tinta} /><View style={{ flex: 1 }}><Text style={s.pasoT}>{l.t}</Text><Text style={s.suave}>{l.parada?.nombre ?? 'Agregar'}</Text></View></Pressable>
              {l.parada && <Toca icono="editar" t={`Cambiar ${l.t}`} color={c.suave} onPress={l.cambiar} />}</View>))}
          {!!aviso && <Text style={s.aviso}>{aviso}</Text>}
        </View>
        <SectionList contentContainerStyle={{ paddingBottom: m.bottom }} sections={secciones} keyExtractor={(p, i) => `${i}|${p.parada.id}`} keyboardShouldPersistTaps="handled" initialNumToRender={20}
          ListEmptyComponent={<Text style={[s.txt, { padding: 16 }]}>Ninguna estación, colonia o esquina se llama así. Prueba con una calle cercana.</Text>}
          renderSectionHeader={({ section }) => <View style={[s.tramo, { paddingHorizontal: 16, backgroundColor: c.fondo }]}><Chip linea={section.linea} lado={28} /><Text style={s.h2}>{section.linea === ALIM ? 'En alimentadora' : `Línea ${section.linea}`}</Text></View>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => listo(item.parada)} style={[s.item, !!item.detalle && { paddingVertical: 8 }]}><Text style={s.txt}>{item.titulo}</Text>{!!item.detalle && <Text style={s.suave}>{item.detalle}</Text>}</Pressable>} />
      </View>
    </Modal>
  );
}
