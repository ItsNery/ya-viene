# Ya viene

App colaborativa, no oficial, para las 4 líneas del RUTA de Puebla. Un teléfono comparte desde el camión y los demás lo ven venir.

## Echarla a andar
1. Crea un proyecto gratuito en supabase.com.
2. En **SQL Editor**, pega todo `servidor/esquema.sql` y dale Run. Repítelo si vienes de la versión 0.1: borra los viajes en curso.
3. Instala el APK, ábrelo y pega la dirección del proyecto y la **clave publicable** (nunca la secreta).

Para que la app ya salga conectada, copia `.env.example` a `.env.local` con tus datos antes de compilar.

## Trazos de las líneas
El repositorio todavía no incluye los KMZ ni `src/lineas.json`, porque falta confirmar los términos de uso de la fuente (ruta.puebla.gob.mx). Sin ellos no compila. Descárgalos, ponlos en `datos-fuente/` con los nombres que aparecen al inicio de `scripts/lineas.py` y corre `python3 scripts/lineas.py`.

## Comandos
- `npm install` y luego `npm run prueba` (lógica, datos y servidor) o `npm run tipos`.
- `npx expo run:android` con el teléfono por USB (necesita Android Studio). Expo Go no sirve: la ubicación con pantalla apagada requiere la app compilada.

## Cómo funciona
- `src/linea.ts`: pega el GPS al trazo, calcula llegadas y decide cuándo dejar de compartir.
- `src/red.ts`: planea rutas con transbordos y detecta en qué línea y sentido vas.
- `src/viaje.ts`: comparte cada 8 segundos o más, también con la pantalla apagada.
- `servidor/esquema.sql`: junta en un camión a quienes van en la misma línea y sentido a menos de 150 m.
- `src/lineas.json`: trazos y paradas. Se genera de `datos-fuente/*.kmz` con `python3 scripts/lineas.py`.

Al servidor solo se manda a cuántos metros va el camión sobre qué línea y sentido, nunca latitud, longitud ni identidad. Se borra al bajar.

## Límites conocidos
- Dos camiones pegados, a menos de 150 m, se ven como uno.
- La velocidad inicial de 17 km/h es un supuesto (`VEL_BASE`); hay que medirla en viajes reales.
- El ramal a Limones de la Línea 2 no está incluido.
- Los transbordos salen de la cercanía entre paradas (250 m en línea recta), no de una lista oficial.
- Los colores de las líneas son nuestros, no los oficiales.
- Cualquiera con la clave puede mandar posiciones falsas. Antes de abrirla al público faltan límites por usuario.
- Las versiones que se repartan deben ir firmadas siempre con la misma llave propia. La llave nunca va en el repositorio.
