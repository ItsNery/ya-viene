import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { type Camion } from './linea';
import { filas, sentido, soloHacia, yEnMapa } from './red';
import { AMARILLO, COLOR, Text, TINTA, useTema } from './ui';

const ALTO = 34, EJE = 48, ABRE = 9;

/** Una vía: va por el centro, y se abre a su lado donde hay estaciones de un solo sentido. */
function via(solos: (0 | 1 | null)[], s: 0 | 1) {
  const y = (i: number) => i * ALTO + ALTO / 2, x = s ? EJE - ABRE : EJE + ABRE;
  const pasa = solos.map((z, i) => i).filter((i) => solos[i] === null || solos[i] === s);
  return pasa.map((i, k) => {
    const mio = solos[i] === s, px = mio ? x : EJE;
    if (!k) return `M${px} ${y(i)}`;
    const j = pasa[k - 1], antes = solos[j] === s ? x : EJE;
    if (i - j === 1) return antes === px ? `L${px} ${y(i)}` : `C${antes} ${y(j) + ALTO / 2} ${px} ${y(j) + ALTO / 2} ${px} ${y(i)}`;
    // Se salta estaciones del otro sentido: sigue por su lado y vuelve al centro.
    const a = antes === x ? '' : `C${antes} ${y(j) + ALTO / 2} ${x} ${y(j) + ALTO / 2} ${x} ${y(j + 1)}`;
    return `${a}L${x} ${y(i - 1)}${px === x ? `L${x} ${y(i)}` : `C${x} ${y(i) - ALTO / 2} ${px} ${y(i) - ALTO / 2} ${px} ${y(i)}`}`;
  }).join('');
}

/** La línea completa con los camiones de los dos sentidos. `marcas` son las paradas de tu viaje. */
export function MapaLinea({ linea, lista, marcas = [], mio }: { linea: number; lista: Camion[]; marcas?: string[]; mio?: string }) {
  const { s, c } = useTema(), nombres = filas(linea), solos = nombres.map((n) => soloHacia(linea, n)), van = lista.filter((x) => x.linea === linea);
  return (
    <View>
      <Text style={s.suave}>{van.length ? '' : 'Nadie comparte en esta línea ahora. '}A la izquierda van hacia {sentido(linea, 1).hacia}; a la derecha, hacia {sentido(linea, 0).hacia}.</Text>
      <View style={{ marginTop: 14 }}>
        <Svg width={EJE * 2} height={nombres.length * ALTO} style={{ position: 'absolute', left: 0, top: 0 }}>
          {([0, 1] as const).map((s) => <Path key={s} d={via(solos, s)} stroke={c.linea(linea)} strokeWidth={4} fill="none" strokeLinecap="round" />)}
        </Svg>
        {nombres.map((n, i) => { const yo = marcas.includes(n), d = yo ? 18 : 12, z = solos[i], x = z === null ? EJE : z ? EJE - ABRE : EJE + ABRE; return (
          <View key={n} style={{ height: ALTO, justifyContent: 'center', paddingLeft: 92 }}>
            <View style={{ position: 'absolute', left: x - d / 2, top: (ALTO - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: c.linea(linea), backgroundColor: yo ? AMARILLO : c.fondo }} />
            <Text numberOfLines={1} style={{ fontSize: 15, color: c.tinta, fontWeight: yo ? '800' : '400' }}>{n}{z !== null && <Text style={{ fontSize: 13, fontWeight: '400', color: c.suave }}>  solo a {sentido(linea, z).hacia}</Text>}</Text>
          </View>); })}
        {van.map((x) => (
          <View key={x.id} accessibilityLabel={`Camión hacia ${sentido(linea, x.sentido).hacia}, ${x.personas} compartiendo`}
            style={{ position: 'absolute', left: x.sentido ? 2 : 60, top: yEnMapa(x) * ALTO + 6, width: 32, height: 22, borderRadius: 6, backgroundColor: x.id === mio ? AMARILLO : COLOR[linea], borderWidth: 1.5, borderColor: x.id === mio ? TINTA : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 18, height: 7, borderRadius: 2, backgroundColor: x.id === mio ? TINTA : '#fff' }} />
          </View>))}
      </View>
    </View>
  );
}
