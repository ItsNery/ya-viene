# Ya viene

App colaborativa, no oficial, para las 4 líneas del RUTA de Puebla. Un teléfono comparte desde el camión y los demás lo ven venir.

## Instalarla
Baja el APK más reciente de [Releases](https://github.com/ItsNery/ya-viene/releases/latest), o agrega `https://github.com/ItsNery/ya-viene` en Obtainium para recibir las actualizaciones. Ya viene conectada: no pide cuentas ni claves. Necesita Android 7 o posterior y un teléfono de 64 bits (arm64).

## Usar tu propio servidor
`.env` trae la dirección y la clave publicable del servidor de la app. Esa clave está hecha para ser pública: solo permite llamar a las funciones de `servidor/esquema.sql`. La clave secreta nunca va aquí.

Para montar el tuyo, crea un proyecto en supabase.com, corre `servidor/esquema.sql` en **SQL Editor** y pon tus datos en `.env.local`, que tiene prioridad y no se sube.

## Desarrollo
Necesitas Node, JDK 17 y Android Studio (o solo el SDK), y un teléfono con depuración USB o un emulador.

```sh
git clone https://github.com/ItsNery/ya-viene && cd ya-viene
npm install
npx expo run:android   # genera android/, compila e instala; después los cambios se ven al guardar
npm run prueba         # lógica, datos y servidor
npm run tipos
```

- Para probar sin subirte a un camión, haz un recorrido falso y reprodúcelo a velocidad 1x en el emulador (Extended controls > Location > Routes) o con una app de ubicación simulada: `npx tsx scripts/recorrido.ts "1|18 Poniente" "1|China Poblana" > viaje.gpx`. Con el servidor real, los demás verían ese camión falso.
- Expo Go no sirve: la ubicación con pantalla apagada requiere la app compilada.
- Si tienes instalada la versión de Releases, desinstálala antes: la firma es distinta.
- `android/` se genera desde `app.json` y no se sube. Configura ahí, no a mano.
- La app de desarrollo usa el servidor real. Para experimentar, pon otro en `.env.local`.
- `servidor/esquema.sql` borra y vuelve a crear las tablas. En un servidor en uso, aplica solo lo que cambió.

## Cómo funciona
- `src/linea.ts`: pega el GPS al trazo, calcula llegadas y decide cuándo dejar de compartir.
- `src/red.ts`: planea rutas con transbordos y detecta en qué línea y sentido vas.
- `src/viaje.ts`: comparte cada 8 segundos o más, también con la pantalla apagada, y avisa antes de tu parada (`src/avisos.ts`).
- `App.tsx` es la pantalla de viaje; `src/Tira.tsx`, el camión acercándose; `src/Lineas.tsx`, la otra pestaña.
- `servidor/esquema.sql`: junta en un camión a quienes van en la misma línea y sentido a menos de 150 m.
- `src/lineas.json`: trazos y paradas. Se genera de `datos-fuente/*.kmz` con `python3 scripts/lineas.py`.

Al servidor solo se manda a cuántos metros va el camión sobre qué línea y sentido, nunca latitud, longitud ni identidad. Se borra al bajar.

También guarda a qué hora pasó el último camión por cada tramo de 250 m, sin decir cuál.

Contra el abuso, el servidor guarda por separado una huella cifrada de la conexión, no la IP, y sin ligarla al viaje; se borra pasados 10 minutos, con el siguiente viaje nuevo. Además rechaza saltos imposibles, limita los viajes nuevos por conexión y solo muestra camiones que de verdad avanzan (100 m al empezar y al menos una vez cada 10 minutos).

## Límites conocidos
- Dos camiones pegados, a menos de 150 m, se ven como uno.
- La velocidad inicial de 17 km/h es un supuesto (`VEL_BASE`); hay que medirla en viajes reales.
- El ramal a Limones de la Línea 2 no está incluido.
- Los transbordos salen de la cercanía entre paradas (250 m en línea recta), no de una lista oficial.
- Los colores de las líneas son nuestros, no los oficiales.
- Los límites del servidor frenan el abuso fácil, pero alguien que programe un recorrido creíble todavía puede simular un camión.
- Las versiones que se repartan deben ir firmadas siempre con la misma llave propia. La llave nunca va en el repositorio.

## Licencia y datos
El código es libre, bajo la [licencia MIT](LICENSE).

Los trazos y paradas (`datos-fuente/` y `src/lineas.json`) vienen de los mapas que publica [RUTA Puebla](https://ruta.puebla.gob.mx), © Gobierno de Puebla, y no están cubiertos por la licencia MIT. La página no indica condiciones de reutilización. `src/lineas.json` es una versión simplificada, con algunos nombres corregidos.

Este proyecto no es oficial ni tiene relación con RUTA o el Gobierno de Puebla.
