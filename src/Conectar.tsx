import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as servidor from './servidor';
import { Boton, Text, TextInput, texto, useTema } from './ui';

export function Conectar({ listo }: { listo: () => void }) {
  const { s, c: color } = useTema(), arriba = useSafeAreaInsets().top;
  const [url, setUrl] = useState(''), [clave, setClave] = useState(''), [error, setError] = useState(''), [va, setVa] = useState(false);
  const probar = async () => {
    setVa(true); setError('');
    const c = { url: url.trim().replace(/\/+$/, ''), clave: clave.trim() };
    try {
      if (!/^https:\/\//.test(c.url)) throw new Error('La dirección debe empezar con https://');
      if (/^sb_secret_/.test(c.clave)) throw new Error('Esa es la clave secreta. Usa la publicable.');
      await servidor.camiones(c);
      await servidor.guardarConexion(c);
      listo();
    } catch (x) { setError(texto(x)); } finally { setVa(false); }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[s.cuerpo, { paddingTop: arriba + 16 }]} keyboardShouldPersistTaps="handled">
        <Text style={s.h2}>Conecta tu servidor</Text>
        <Text style={s.suave}>Solo se hace una vez. Los dos datos están en tu proyecto de Supabase, en los ajustes de API.</Text>
        <TextInput style={s.campo} value={url} onChangeText={setUrl} placeholder="https://tu-proyecto.supabase.co" placeholderTextColor={color.suave} autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="Dirección del proyecto" />
        <TextInput style={s.campo} value={clave} onChangeText={setClave} placeholder="Clave publicable" placeholderTextColor={color.suave} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Clave publicable" />
        {!!error && <Text style={s.aviso}>{error}</Text>}
        <Boton linea={1} t={va ? 'Probando…' : 'Conectar'} off={va || !url || !clave} onPress={probar} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

