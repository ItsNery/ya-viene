import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { esAlimentadora } from './alimentadoras';
import { AMARILLO, COLOR } from './ui';

export const VENTANA = 6; // estaciones que caben antes de la tuya
const ANCHO = 640, ALTO = 104, CAMION = 256, RECORRE = 290;

/**
 * El camión articulado llegando a tu estación. `faltan` son estaciones, con decimales; null si no viene ninguno.
 * Los puntos sobre la calle son las estaciones que quedan en medio.
 */
export function Escena({ linea, faltan, lleno, fin }: { linea: number; faltan: number | null; lleno?: number; fin: string }) {
  const [w, setW] = useState(0), quieto = useRef(false), avance = useRef(new Animated.Value(0)).current, listo = useRef(false);
  const k = w / ANCHO, hasta = faltan === null ? 0 : RECORRE * (1 - Math.min(Math.max(faltan / VENTANA, 0), 1)) * k;
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((x) => { quieto.current = x; }).catch(() => {}); }, []);
  useEffect(() => {
    if (!w || faltan === null) { listo.current = false; return; }
    if (!listo.current || quieto.current) { avance.setValue(hasta); listo.current = true; return; }
    Animated.timing(avance, { toValue: hasta, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [hasta, w, faltan === null]);
  const n = Math.max(0, Math.ceil(faltan ?? 0)), color = COLOR[linea], ali = esAlimentadora(linea);
  return (
    <View accessible accessibilityRole="image" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: ANCHO / ALTO, marginTop: 10 }}
      accessibilityLabel={faltan === null ? `${ali ? 'Parada' : 'Estación'} ${fin}, sin camión a la vista` : n ? `Al camión le faltan ${n} ${ali ? 'paradas' : 'estaciones'} para ${fin}` : `El camión está en ${fin}`}>
      <Svg width="100%" height="100%" viewBox={`0 20 ${ANCHO} ${ALTO}`} style={{ position: 'absolute' }}>
        <Path d="M0 108H640" stroke="#fff" strokeWidth={3} />
        <Path d="M0 119H640" stroke={AMARILLO} strokeWidth={3} strokeDasharray="26 16" />
        {Array.from({ length: VENTANA }, (_, i) => i).filter((i) => faltan !== null && VENTANA - i < faltan - 0.3).map((i) => <Circle key={i} cx={CAMION - 2 + (RECORRE * i) / VENTANA} cy={108} r={6} fill={color} stroke="#fff" strokeWidth={3} />)}
        {ali ? <><G fill="#fff"><Path d="M596 46h6v62h-6z" /><Rect x={578} y={28} width={42} height={34} rx={5} /></G><Path d="M588 37h22v11h-22zM590 51h5v4h-5zM603 51h5v4h-5z" fill={color} /></>
          : <G fill="#fff"><Path d="M548 24h88v8h-88z" /><Path d="M556 32h5v75h-5zM622 32h5v75h-5z" /><Path d="M561 62h61v36h-61z" opacity={0.3} /><Path d="M566 84h50v5h-50z" /></G>}
      </Svg>
      {w > 0 && faltan !== null && <Animated.View style={{ position: 'absolute', left: 0, top: 6 * k, width: CAMION * k, height: 86 * k, transform: [{ translateX: avance }] }}>
        <Svg width="100%" height="100%" viewBox={`0 26 ${CAMION} 86`}>
          {ali ? <><Path d="M92 38q0-8 8-8h128q14 0 17 14l5 30v24H92z" fill="#fff" /><Path d="M92 80h158v7H92z" fill={AMARILLO} /><Path d="M100 40h108v28H100zM214 40h15l8 28h-23z" fill="#17256b" /></>
          : <><Path d="M4 38q0-8 8-8h104v68H4zM132 30h96q14 0 17 14l5 30v24H132z" fill="#fff" />
          <Path d="M116 34h16v60h-16z" fill="#c3cbe8" /><Path d="M120 34v60M124 34v60M128 34v60" stroke={color} strokeWidth={1.5} />
          <Path d="M4 80h112v7H4zM132 80h118v7H132z" fill={AMARILLO} /><Path d="M12 40h96v28H12zM140 40h68v28h-68zM214 40h15l8 28h-23z" fill="#17256b" /></>}
          {lleno !== undefined && (ali ? [109, 125, 141, 157, 173, 189] : [20, 36, 52, 68, 84, 100, 148, 164, 180, 196]).filter((_, i) => i % 3 <= lleno).map((x) => <G key={x} fill="#a9baff"><Circle cx={x} cy={54} r={5} /><Path d={`M${x - 6} 68q0-9 6-9t6 9z`} /></G>)}
          <G fill="#0c1433" stroke="#cfd6f2" strokeWidth={4}>{(ali ? [122] : [38, 158]).map((x) => <Circle key={x} cx={x} cy={98} r={10} />)}<Circle cx={222} cy={98} r={10} /></G>
        </Svg></Animated.View>}
    </View>
  );
}
