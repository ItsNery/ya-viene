import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { type Camion } from './linea';
import { enLinea, numero, renglones, sentido, yEnMapa, type Renglon } from './red';
import { AMARILLO, COLOR, Text, TINTA, useTema } from './ui';

const ALTO = 34, DOBLE = 50, EJE = 48, ABRE = 9;

const RAMAL = renglones(5).slice(renglones(5).findIndex(([n]) => n === 'Cristal'));
type Mapa = { linea: number; lista: Camion[]; marcas?: string[]; mio?: string };

/** La línea completa con los camiones de los dos sentidos. `marcas` son las paradas de tu viaje. */
export function MapaLinea({ linea, lista, marcas = [], mio }: Mapa) {
  const { s } = useTema(), van = lista.filter((x) => numero(x.linea) === linea);
  // Los del servicio a Alpha salen en el mapa de la 3 mientras van por la misma calle; después, en el ramal.
  const aqui = van.flatMap((x) => { const m = enLinea(x, linea); return m === null ? [] : [{ ...x, linea, metros: m }]; });
  const alla = van.filter((x) => enLinea(x, linea) === null), enRamal = linea === 3 && marcas.some((m) => RAMAL.slice(1).some(([n]) => n === m));
  const troncal = <Via key="troncal" {...{ linea, marcas, mio }} filas={renglones(linea)} van={aqui} />;
  const ramal = linea === 3 && <View key="ramal" style={{ marginTop: 18, marginBottom: enRamal ? 18 : 0 }}>
    <Text style={[s.txt, { fontWeight: '800' }]}>Servicio Valsequillo a Alpha</Text><Text style={s.suave}>Es el mismo camino hasta Cristal, y de ahí se va a la 11 Sur.</Text>
    <Via {...{ marcas, mio }} linea={5} filas={RAMAL} van={alla} /></View>;
  return (
    <View>
      <Text style={s.suave}>{van.length ? '' : 'Nadie comparte en esta línea ahora. '}A la izquierda van hacia {sentido(linea, 1).hacia}; a la derecha, hacia {sentido(linea, 0).hacia}{linea === 3 ? ' o Alpha' : ''}.</Text>
      {enRamal ? [ramal, troncal] : [troncal, ramal]}
    </View>
  );
}

function Via({ linea, filas, van, marcas = [], mio }: { linea: number; filas: Renglon[]; van: Camion[]; marcas?: string[]; mio?: string }) {
  const { c } = useTema();
  const par = filas.map(([a, b]) => a !== b), alto = par.map((p) => (p ? DOBLE : ALTO)), y: number[] = [];
  alto.reduce((t, h) => { y.push(t + h / 2); return t + h; }, 0);
  const total = alto.reduce((t, h) => t + h, 0), enY = (r: number) => { const i = Math.floor(r); return y[i] + (r - i) * ((y[i + 1] ?? y[i]) - y[i]); };
  // Cada sentido es una vía: juntas al centro, y separadas donde las paradas son pareja.
  const x = (i: number, k: number) => (par[i] ? EJE + (k ? -ABRE : ABRE) : EJE);
  const via = (k: number) => y.map((h, i) => { if (!i) return `M${x(0, k)} ${h}`; const m = (y[i - 1] + h) / 2; return `C${x(i - 1, k)} ${m} ${x(i, k)} ${m} ${x(i, k)} ${h}`; }).join('');
  return (
      <View style={{ marginTop: 14 }}>
        <Svg width={EJE * 2} height={total} style={{ position: 'absolute', left: 0, top: 0 }}>
          {([0, 1] as const).map((s) => <Path key={s} d={via(s)} stroke={c.linea(linea)} strokeWidth={4} fill="none" strokeLinecap="round" />)}
        </Svg>
        {filas.map((f, i) => (
          <View key={i} style={{ height: alto[i], justifyContent: 'center', paddingLeft: 104 }}>
            {([1, 0] as const).filter((k) => f[k] !== null && (k || par[i])).map((k) => { const yo = marcas.includes(f[k]!), d = yo ? 18 : 12; return (
              <View key={k} style={{ position: 'absolute', left: x(i, k) - d / 2, top: (alto[i] - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: c.linea(linea), backgroundColor: yo ? AMARILLO : c.fondo }} />); })}
            {([1, 0] as const).filter((k) => f[k] !== null && (k || par[i])).map((k) => (
              <Text key={k} numberOfLines={1} style={{ fontSize: 15, color: c.tinta, fontWeight: marcas.includes(f[k]!) ? '800' : '400' }}>{f[k]}{par[i] && <Text style={{ fontSize: 13, fontWeight: '400', color: c.suave }}>  {f[1 - k] === null ? 'solo a' : 'a'} {sentido(linea, k).hacia}</Text>}</Text>))}
          </View>))}
        {van.map((v) => (
          <View key={v.id} accessibilityLabel={`Camión hacia ${sentido(linea, v.sentido).hacia}, ${v.personas} compartiendo`}
            style={{ position: 'absolute', left: v.sentido ? 0 : 66, top: enY(yEnMapa(v, filas)) - 11, width: 32, height: 22, borderRadius: 6, backgroundColor: v.id === mio ? AMARILLO : COLOR[linea], borderWidth: 1.5, borderColor: v.id === mio ? TINTA : '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 18, height: 7, borderRadius: 2, backgroundColor: v.id === mio ? TINTA : '#fff' }} />
          </View>))}
      </View>
  );
}
