# Para meterle mano al código

Está hecha con Expo y React Native, en TypeScript. El servidor es Supabase: puro Postgres con funciones, sin nada más en medio.

## Para arrancar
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
- `servidor/esquema.sql` borra todo y lo vuelve a crear, también los promedios. En un servidor en uso, corre solo lo nuevo de `servidor/cambios/`.

## Usar tu propio servidor
`.env` trae la dirección y la clave publicable del servidor de la app. Esa clave está hecha para ser pública: solo permite llamar a las funciones de `servidor/esquema.sql`. La clave secreta nunca va aquí.

Si quieres montar el tuyo, crea un proyecto en supabase.com, corre `servidor/esquema.sql` en **SQL Editor** y pon tus datos en `.env.local`, que tiene prioridad y no se sube.

## Qué hay en cada archivo
- `src/linea.ts`: pega el GPS al trazo, calcula llegadas y decide cuándo dejar de compartir.
- `src/red.ts`: planea rutas con transbordos y detecta en qué línea y sentido vas.
- `src/viaje.ts`: comparte cada 8 segundos o más, también con la pantalla apagada, y avisa antes de tu parada (`src/avisos.ts`). Deslizar la app para cerrarla no corta el viaje; al abrirla se vuelve a prender la ubicación por si el sistema la apagó.
- `scripts/lineas.py`: `NO_PARA` lista las estaciones donde el camión solo para en un sentido, porque el KMZ no lo dice. Si la cambias, corrige también `servidor/esquema.sql`.
- `App.tsx` es la pantalla de viaje; `src/Escena.tsx`, el camión llegando a tu estación; `src/MapaLinea.tsx`, la línea con sus camiones; `src/Lineas.tsx`, la otra pestaña. Colores y estilos, claros y oscuros, están en `src/ui.tsx`.
- `servidor/esquema.sql`: junta en un camión a quienes van en la misma línea y sentido a menos de 150 m.
- `src/Reportes.tsx`: reportes desde la parada y teléfonos; las opciones y cuáles le importan a tu viaje están en `src/tiposReporte.ts`. Cuánto dura cada uno está en `reportes_parada()`, en el servidor.
- `src/alimentadoras.ts`: las 36 alimentadoras e integradoras, con su buscador; `src/Rutas.tsx`, sus pantallas. En los datos y en el servidor su línea va de 1000 en adelante (`id_de` en `scripts/alimentadoras.py`: la A30 es 1300, la A6A es 1061, la Integradora 2A es 9021). No cambies esos números, porque los promedios guardados dependen de ellos.
- `src/combinar.ts`: busca viajes que mezclan líneas y alimentadoras, y las esquinas y colonias que se pueden escoger. Solo propone algo si ahorra 8 minutos o más (`VALE`) o si es la única manera. Las esperas que supone están en `ESPERA`.
- `src/novedades.ts`: la revisión diaria con la app cerrada. `src/Corrige.tsx`: lo que la gente marca mal en una ruta.
- `src/alimentadoras.json`: sale de `datos-fuente/alimentadoras.json` con `python3 scripts/alimentadoras.py`. Si cambian las paradas o el largo de una ruta, el servidor también tiene que saberlo: `--sql` da la lista.
- `src/enMapa.ts`: qué se tocó en el mapa y qué se dice de esa estación, sin React Native; `src/Ficha.tsx`, lo que sale abajo al tocar.
- `src/Mapa.tsx`: la pestaña del mapa y el recorrido de cada alimentadora sobre las calles, con MapLibre; `src/mapaEstilo.ts`, cómo se ve. Las calles son mosaicos de `assets/mapa/calles` y los genera `scripts/calles.py`; las letras, `scripts/letras.js`. `plugins/mapa.js` los copia a la app al generar `android/`. Van sueltos y sin comprimir porque MapLibre en Android no puede leer por partes un PMTiles que venga dentro de la app. Al tocar una estación se dibujan las alimentadoras que salen de ahí; el botón las prende todas, tenues y debajo de las líneas, y empieza apagado cada vez que se abre la app.
- `src/lineas.json`: trazos y paradas. Se genera de `datos-fuente/*.kmz` con `python3 scripts/lineas.py`.

## Qué guarda el servidor
- `public.viajes`: id al azar, línea, sentido, metros sobre la línea y horas. Al bajarte se borra. Si no se pudo, deja de mostrarse a los 90 segundos y se borra solo pasada una hora.
- `public.reportes`: las respuestas (lleno, clima, wifi). Se borran junto con el viaje.
- `privado.reportes_parada`: línea, sentido, estación, qué se reportó, si sigue y la hora. El id es al azar, distinto para cada reporte, y sirve para no contar dos veces a la misma persona. Se borran pasadas 3 horas.
- `privado.pasos`: a qué hora pasó el último camión por cada tramo de 250 m. No dice cuál camión ni qué viaje.
- `privado.tramos`: por mes, tipo de día y hora, cuánto se tarda en cruzar cada tramo de 250 m y cuánto pasó desde el camión anterior. Solo sumas y cuántos registros van.
- `privado.conteos`: por mes, tipo de día y hora, cuántas subidas y bajadas hubo en cada estación. Van por separado a propósito, para no poder armar el viaje de nadie.
- `privado.correcciones`: por mes, cuántas veces se marcó que algo no coincide en una alimentadora. Solo la suma.
- `privado.aviso`: los avisos que publicamos nosotros.
- `privado.intentos`: para frenar abusos, un hash con sal de la IP y la hora en que esa conexión empezó un viaje, hizo un reporte o marcó una corrección. No está ligado a ninguno y se borra pasados 10 minutos.
- Lo vencido lo borra `privado.limpiar()`, cada 5 minutos con `pg_cron`. Donde no hay `pg_cron`, se borra cuando alguien empieza un viaje o reporta.

Los viajes no se guardan ni para analizarlos: lo útil se suma en el momento y el viaje se borra. Las sumas sí se quedan.

Nadie lee las tablas directo: todo pasa por las funciones de `servidor/esquema.sql`. Aparte, Supabase guarda sus propios registros de conexión, con la IP.

El servidor también rechaza saltos imposibles, permite 40 viajes nuevos y 30 reportes por conexión cada 10 minutos y solo muestra camiones que avanzan: 100 m para aparecer y al menos otros 100 m cada 10 minutos.

## Ver las estadísticas
En el **SQL Editor** de Supabase. El resultado se puede bajar como CSV, y conviene hacerlo de vez en cuando porque el plan gratis no incluye respaldos.

Estaciones más usadas (por quienes traen la app, que no son todos los del RUTA):

```sql
select e.linea, e.nombre, sum(c.subidas) as subidas, sum(c.bajadas) as bajadas
from privado.conteos c join privado.estaciones e using (linea, sentido, estacion)
group by 1, 2 having sum(c.subidas + c.bajadas) >= 10 order by sum(c.subidas + c.bajadas) desc;
```

Velocidad por línea y hora, entre semana:

```sql
select linea, sentido, hora, round((sum(pasadas) * 250 / sum(segundos) * 3.6)::numeric, 1) as km_h, sum(pasadas) as registros
from privado.tramos where dia = 0 and pasadas > 0 group by 1, 2, 3 order by 1, 2, 3;
```

Cada cuántos minutos se vio pasar un camión. Solo cuenta los compartidos, así que casi siempre pasan más seguido:

```sql
select linea, sentido, hora, round((sum(entre) / sum(intervalos) / 60)::numeric, 1) as minutos, sum(intervalos) as registros
from privado.tramos where intervalos > 0 group by 1, 2, 3 order by 1, 2, 3;
```

Qué dice la gente que no coincide en las alimentadoras (`parada` 0 es toda la ruta; las demás cuentan desde 1, en el orden de `src/alimentadoras.json`):

```sql
select linea, sentido, parada, tipo, sum(veces) as veces from privado.correcciones group by 1, 2, 3, 4 order by 5 desc;
```

## Detalles que conviene saber
- La subida se cuenta en la última estación que quedó atrás al tocar "Ya me subí"; si alguien lo toca tarde, sale corrida.
- La velocidad inicial de 17 km/h es un supuesto (`VEL_BASE` en `src/linea.ts`). Donde ya hay 3 pasadas o más, la app usa el tiempo medido (`tiempos()` en el servidor).
- El horario de cada línea está a mano en `HORARIO`, en `src/red.ts`. Si el RUTA lo cambia, hay que cambiarlo ahí.
- Los transbordos salen de la cercanía entre paradas (250 m en línea recta), no de una lista oficial.
- Quienes van en la misma línea y sentido, a menos de 150 m, cuentan como el mismo camión.
- Después de publicar una versión en Releases, avísale a la app desde el SQL Editor: `update privado.version set numero = '0.5.0';`. Hazlo al final, para no mandar a nadie a bajar algo que todavía no está.
- Para avisar de un cambio en el servicio: `insert into privado.aviso (titulo, texto, hasta) values ('Título corto', 'Qué cambia y desde cuándo.', now() + interval '7 days');`. Sale en Viaje y, a quien dio permiso de notificaciones, como notificación. Les llega a todos: revísalo antes.
- `RECEIVE_BOOT_COMPLETED` está bloqueado en `app.json` para que nada se prenda solo al reiniciar el teléfono. Por eso la revisión diaria se reanuda al abrir la app.
- Los APK que se reparten van firmados siempre con la misma llave, y esa llave nunca va en el repo.

## Alimentadoras

`datos-fuente/alimentadoras.json` son los KMZ de RUTA ya limpios. Cada KMZ trae todas las paradas de la ruta sin decir de qué sentido son, así que se dejaron solo las que quedan del lado por donde va el camión. El nombre es el de la esquina más cercana, salvo unas que se pusieron a mano (`A_MANO`). La A21 y la A29 traen además un recorrido marcado "D" y "S-D", y la A25 dos versiones; aquí está solo uno de cada una.

No entran al planeador de las líneas (`planear` en `src/red.ts`); las combina `src/combinar.ts`. En los reportes sus paradas viajan como "Parada 12", porque así se llaman en el servidor. El servidor solo las manda a quien las pide, con `camiones(p_todas => true)`, porque las versiones anteriores a la 0.6 no las conocen. En un servidor en uso: `servidor/cambios/008-alimentadoras.sql`, antes de publicar la 0.6.

## Servicio a Alpha

RUTA anunció que el Valsequillo-Alpha (línea 5 en los datos) se volvería un ciclo entre Alpha y 16 de Septiembre (línea 6) el 30 de diciembre de 2026, y un día antes lo pospuso sin fecha. El ciclo está listo pero apagado. La fecha la dice el servidor, para moverla o cancelarla sin publicar otra versión: `update privado.version set ciclo_desde = '2027-01-15 00:00 America/Mexico_City';`, o `null` para quitarla. La app la pregunta al abrir y luego cada 6 horas, la guarda en el teléfono (`src/fecha.ts`) y cambia sola ese día, aunque no haya internet. No cambia a medio viaje. En un servidor en uso: `servidor/cambios/009-fecha-ciclo.sql`, antes de publicar la 0.6. Van con números distintos para no mezclar sus tiempos. El trazo del ciclo es el mapa oficial, en `datos-fuente/`. En Camacho solo para cuando va hacia 16 de Septiembre, y ahí todos bajan; para ir a Alpha se sube en 16 de Septiembre. Lo confirmó RUTA en Facebook en diciembre de 2026. Está en `NO_PARA`, en `scripts/lineas.py`. En un servidor en uso: `servidor/cambios/007-ciclo-alpha.sql`.

Lo que sigue es del servicio que corre hoy.

La Línea 3 tiene dos servicios: Valsequillo-CAPU y Valsequillo-Alpha. En los datos y en el servidor el segundo es la línea 5; en pantalla siempre dice Línea 3 (`numero()` en `src/red.ts`). RUTA no publica su trazo, así que sale de `datos-fuente/ramal-alpha.json`, dibujado a mano de Cristal a Alpha. Para ponerlo en un servidor en uso: `servidor/cambios/005-alpha.sql`.
