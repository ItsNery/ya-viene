import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { enEstacion } from './alimentadoras';
import { type Camion } from './linea';
import { CICLO, enLinea, numero, renglones, sentido, yEnMapa, type Recorte } from './red';
import { ALIM, AMARILLO, COLOR, Text, TINTA, useTema } from './ui';

const ALTO = 34, DOBLE = 50, EJE = 48, ABRE = 9, LADO = 100; // LADO: cuánto se aparta el ramal
// De la Línea 3 sale un ramal a Alpha: en Cristal el servicio de antes, en Camacho el ciclo.
const CRUCE = CICLO ? 'C.C. Camacho Espíritu' : 'Cristal';
const RAMAL = CICLO ? renglones(6).slice(0, 3).reverse() : renglones(5).slice(renglones(5).findIndex(([n]) => n === CRUCE));

/** La línea con los camiones de los dos sentidos, completa o solo el tramo de `solo`. `marcas` son las paradas de tu viaje. */
export function MapaLinea({ linea, lista, marcas = [], mio, solo, alEstacion }: { alEstacion?: (parada: string) => void; solo?: Recorte; linea: number; lista: Camion[]; marcas?: string[]; mio?: string }) {
  const { s, c } = useTema(), serv = solo?.servicio ?? linea, filas = solo ? renglones(solo.servicio).slice(solo.de, solo.a + 1) : renglones(linea);
  const cruce = linea === 3 && !solo ? filas.findIndex(([n]) => n === CRUCE) : -1;
  // En qué renglón va un camión de este mapa; null si va por el ramal.
  const renglon = (v: Camion) => {
    const m = enLinea(v, serv);
    if (m !== null) return yEnMapa({ ...v, linea: serv, metros: m }) - (solo?.de ?? 0);
    // El ciclo también corre por la línea, de Camacho (su renglón 2) a 16 de Septiembre.
    const r = v.linea === 6 && !solo ? yEnMapa(v) - 2 : -1;
    return r < 0 ? null : cruce + r;
  };
  const van = lista.filter((x) => { if (numero(x.linea) !== linea) return false; const r = renglon(x); return !solo || (r !== null && r >= 0 && r <= filas.length - 1); });
  const par = filas.map(([a, b]) => a !== b), alto = par.map((p) => (p ? DOBLE : ALTO)), y: number[] = [];
  // Bajo el cruce se deja lugar para las paradas del ramal.
  const total = alto.reduce((t, h, i) => { y.push(t + h / 2); return t + h + (i === cruce ? ALTO * (RAMAL.length - 1) : 0); }, 0);
  const yr = RAMAL.map((_, i) => (y[cruce] ?? 0) + i * ALTO);
  const entre = (l: number[], r: number) => { const i = Math.floor(r); return l[i] + (r - i) * ((l[i + 1] ?? l[i]) - l[i]); };
  // Cada sentido es una vía: juntas al centro, y separadas donde las paradas son pareja.
  const x = (i: number, k: number) => (par[i] ? EJE + (k ? -ABRE : ABRE) : EJE);
  const via = (k: number) => y.map((h, i) => { if (!i) return `M${x(0, k)} ${h}`; const m = (y[i - 1] + h) / 2; return `C${x(i - 1, k)} ${m} ${x(i, k)} ${m} ${x(i, k)} ${h}`; }).join('');
  const punto = (key: string, n: string, cx: number, cy: number) => { const yo = marcas.includes(n), d = yo ? 18 : 12; return (
    <View key={key} style={{ position: 'absolute', left: cx - d / 2, top: cy - d / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: c.linea(linea), backgroundColor: yo ? AMARILLO : c.fondo }} />); };
  const letra = (n: string) => ({ fontSize: 15, color: c.tinta, fontWeight: marcas.includes(n) ? '800' as const : '400' as const });
  // Cuántas alimentadoras salen de ahí; tocarlo abre cuáles. Con un nombre largo no cabe la palabra completa.
  const ali = (n: string) => { const id = `${linea}|${n}`, k = alEstacion ? enEstacion(id).length : 0; return k ? <Text accessibilityRole="link" accessibilityLabel={`${k} alimentadora${k > 1 ? 's' : ''} en ${n}`} onPress={() => alEstacion!(id)} style={{ fontSize: 14, fontWeight: '600', color: c.linea(ALIM), textDecorationLine: 'underline' }}>{n.length > 18 ? `${k} alim.` : `${k} alimentadora${k > 1 ? 's' : ''}`}</Text> : null; };
  const lugar = (v: Camion) => {
    const n = renglon(v), lado = v.sentido ? 0 : 66;
    if (n !== null) return { left: lado, top: entre(y, n) - 11 };
    const r = Math.max(0, v.linea === 6 ? 2 - yEnMapa(v) : yEnMapa(v, RAMAL));
    return { left: (v.linea === 6 ? 66 - lado : lado) + // en el ramal, hacia Alpha es hacia abajo
      LADO * Math.min(1, r), top: entre(yr, r) - 11 };
  };
  return (
    <View>
      {(!solo || van.length > 0) && <Text style={s.suave}>A la izquierda van hacia {sentido(serv, 1).hacia}; a la derecha, hacia {sentido(serv, 0).hacia}{serv === 3 && !CICLO ? ' o Alpha' : ''}.{cruce >= 0 && CICLO ? ' En el ramal, a la derecha van hacia Alpha.' : ''}</Text>}
      <View style={{ marginTop: 14, height: total }}>
        <Svg width={EJE * 2 + LADO} height={total} style={{ position: 'absolute', left: 0, top: 0 }}>
          {([0, 1] as const).map((s) => <Path key={s} d={via(s)} stroke={c.linea(linea)} strokeWidth={4} fill="none" strokeLinecap="round" />)}
          {cruce >= 0 && <Path d={`M${EJE} ${yr[0]}C${EJE} ${yr[0] + ALTO * 0.7} ${EJE + LADO} ${yr[1] - ALTO * 0.7} ${EJE + LADO} ${yr[1]}V${yr.at(-1)}`} stroke={c.linea(linea)} strokeWidth={4} fill="none" strokeLinecap="round" />}
        </Svg>
        {filas.map((f, i) => (
          <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: y[i] - alto[i] / 2, height: alto[i], justifyContent: 'center', paddingLeft: 104 }}>
            {([1, 0] as const).filter((k) => f[k] !== null && (k || par[i])).map((k) => punto(`p${k}`, f[k]!, x(i, k), alto[i] / 2))}
            {([1, 0] as const).filter((k) => f[k] !== null && (k || par[i])).map((k) => (
              <Text key={k} numberOfLines={1} style={letra(f[k]!)}>{f[k]}{par[i] && <Text style={{ fontSize: 13, fontWeight: '400', color: c.suave }}>  {f[1 - k] === null ? 'solo a' : 'a'} {sentido(serv, k).hacia}</Text>}{!par[i] && !!ali(f[k]!) && <Text>{'   '}{ali(f[k]!)}</Text>}</Text>))}
          </View>))}
        {cruce >= 0 && RAMAL.slice(1).map(([n], i) => (
          <View key={n} style={{ position: 'absolute', left: 0, right: 0, top: yr[i + 1] - ALTO / 2, height: ALTO, justifyContent: 'center', paddingLeft: 104 + LADO }}>
            {punto('p', n!, EJE + LADO, ALTO / 2)}<Text numberOfLines={1} style={letra(n!)}>{n}</Text></View>))}
        {van.map((v) => (
          <View key={v.id} accessibilityLabel={`Camión hacia ${sentido(v.linea, v.sentido).hacia}, ${v.personas} compartiendo`}
            style={{ position: 'absolute', ...lugar(v), width: 32, height: 22, borderRadius: 6, backgroundColor: v.id === mio ? AMARILLO : COLOR[linea], borderWidth: 1.5, borderColor: v.id === mio ? TINTA : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 18, height: 7, borderRadius: 2, backgroundColor: v.id === mio ? TINTA : '#fff' }} />
          </View>))}
      </View>
    </View>
  );
}
