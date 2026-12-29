# Ya viene

**¿Ya mero pasa el RUTA o me voy caminando?** Moovit y Maps te dan los horarios, pero no te dicen por dónde viene el camión. Esta app sí, siempre y cuando alguien que vaya arriba lo esté compartiendo.

La mantenemos los mismos usuarios del RUTA de Puebla. Te subes, tocas un botón y los que están esperando ven dónde va tu camión, en cuánto llega y si todavía cabe gente. Mañana te toca a ti ver el de alguien más.

![Cuatro pantallas de la app: con un camión en camino, compartiendo desde arriba, reportar desde la parada y la pestaña de líneas en modo oscuro](docs/pantallas.png)

Funciona con las 4 líneas, en los dos sentidos y con transbordos, incluido el servicio a Alpha de la Línea 3, que desde el 30 de diciembre de 2026 es un ciclo entre Alpha y 16 de Septiembre. También trae las 36 alimentadoras e integradoras. No es una app oficial del RUTA.

## Descárgala
Por ahora solo hay para Android (7 en adelante, 64 bits).

1. Baja el APK de [la última versión](https://github.com/ItsNery/ya-viene/releases/latest).
2. Ábrelo. Android te va a pedir permiso para instalar apps que no son de la Play Store; es normal, porque todavía no está ahí.
3. Listo. No hay que crear cuenta ni configurar nada.

Si usas [Obtainium](https://github.com/ImranR98/Obtainium), agrega `https://github.com/ItsNery/ya-viene` y te avisa cuando salga una nueva.

## Cómo se usa
Pon en qué parada estás y a dónde vas: una estación, una colonia o una esquina. Si alguien viene compartiendo, ves en cuánto llega y cuántas estaciones le faltan. Si no, por lo menos sabes cuánto dura tu viaje y, cuando hay registro, hace cuánto pasó el último. Fuera de horario te dice a qué hora empieza el servicio.

Ya arriba, toca **Ya me subí**. La app reconoce en qué línea vas y empieza a compartir. Puedes apagar la pantalla: te avisa antes de tu parada y deja de compartir sola cuando llegas. De paso te pregunta si va lleno, cómo está el clima y si jala el wifi (o si de plano ni hay). Contestar es opcional, pero le ayuda al que viene atrás.

Desde la parada también puedes avisar, con el megáfono de abajo: si acaba de pasar uno, si pasó y no se paró, si llevas mucho esperando, si la estación está cerrada o si hay desvío o tráfico. Los avisos caducan solos, entre 15 minutos y 2 horas. Ahí mismo están los teléfonos de emergencias y del RUTA, también cuando ya vas arriba.

**Alimentadoras:** si con una llegas bastante antes, Viaje te la propone sola y tú decides si la usas o te vas solo por las líneas. Para verlas todas, en la pestaña Líneas, toca **Alimentadoras**. Salen primero las que pasan cerca de ti, y puedes buscar la tuya por colonia, calle, estación o número. Al abrir una ves en cuánto llega a tu parada, cuáles otras te sirven y su recorrido, y ahí mismo la compartes con **Ya me subí**. Si la usas diario, guárdala y te sale en Viaje. Como van entre el tráfico, el tiempo es un rango. Si algo no coincide con la calle, dilo en **¿Algo no coincide?**, hasta abajo de cada ruta.

**Avisos:** si le diste permiso de notificaciones, tu teléfono pregunta una vez al día si salió una versión nueva o cambió el servicio, y te lo dice. Si no los quieres, apágalos en los ajustes de Android, en las notificaciones de la app: vienen aparte de los de tu parada.

En **Mapa** están las cuatro líneas con sus estaciones sobre las calles de Puebla, los camiones que alguien va compartiendo, y tu punto si diste permiso de ubicación. Toca una estación para ver hacia dónde pasan los camiones, a qué se cambia ahí y qué alimentadoras salen, y para ir o salir desde ella. Toca un camión para ver por dónde va. El recorrido de cada alimentadora también se ve sobre las calles, desde su pantalla. Las calles vienen dentro de la app: funciona sin internet y nadie se entera de qué parte estás viendo.

## ¿Y mis datos?
No vendemos tu información, y tampoco tenemos mucho que vender: la app no sabe quién eres. No pide nombre, correo ni teléfono, y no trae anuncios ni rastreadores.

**Tu ubicación solo se comparte mientras vas arriba**, después de tocar "Ya me subí". Tu celular no manda tus coordenadas: calcula en qué punto de la línea va el camión y manda eso, con un número al azar que cambia en cada viaje. Los demás ven un camión, no a una persona. Cuando te bajas, el viaje se borra del servidor. Si en ese momento no hay señal, deja de verse al minuto y medio y se borra después. Los demás ya no lo ven y nosotros tampoco.

**Lo que sí conservamos son sumas de todos los viajes juntos**, para calcular mejor los tiempos y saber qué estaciones se usan más: cuánto tarda el camión en cada tramo, cada cuánto pasa y cuánta gente sube o baja en cada estación, por mes y hora. Ahí no queda tu recorrido, ni quién lo hizo, ni que la persona que subió en una estación es la misma que bajó en otra. Tampoco publicamos conteos de menos de 10 personas.

Casa, Trabajo, tu última ruta y tus alimentadoras se quedan en tu celular. Tampoco se van en el respaldo de Google.

Para que no digas que no te avisamos:

- **Conexión:** como cualquier servicio en internet, Supabase (donde vive el servidor) registra las conexiones con su dirección IP. En el plan que usamos, esos registros duran [un día](https://supabase.com/pricing).
- **Abuso:** para que nadie llene la app de camiones inventados, al empezar un viaje guardamos una huella de tu conexión. No es tu IP ni está ligada a tu viaje, y se borra sola unos 15 minutos después.
- **Si vas solo compartiendo:** quien ya sepa que vas en ese camión puede ver por dónde va. Si eso te preocupa, no compartas ese viaje; la app te sirve igual para ver los demás.
- **Reportes desde la parada:** guardamos la parada, qué reportaste y la hora, con un número al azar distinto para cada reporte. Tu celular revisa que estés cerca, pero no manda tu ubicación. También guardamos la misma huella de tu conexión, para frenar abusos. Dejan de verse en 2 horas o menos, y se borran solos pasadas 3.
- **Versiones y avisos:** al abrir la app, y una vez al día si le diste permiso de notificaciones, le pregunta a nuestro servidor cuál es la última versión y si hay cambios en el servicio. No manda la tuya ni nada de tu celular.
- **Correcciones de alimentadoras:** solo sumamos cuántas personas marcaron cada cosa, por mes. También usan la huella de tu conexión, para frenar abusos.
- **Paradas:** cuando no viene ningún camión, la app le pregunta al servidor hace cuánto pasó uno por tu parada. Esa consulta no se guarda en nuestra base.

No te prometemos seguridad perfecta, porque nadie puede. Lo que hicimos fue guardar lo menos posible, para que haya poco que se pueda filtrar. Y no tienes que creernos: todo el código está aquí. Lo que se guarda, tabla por tabla, está en [DESARROLLO.md](DESARROLLO.md#qué-guarda-el-servidor).

## Lo que todavía le falta
Está en pruebas, así que tómala con calma:

- Los tiempos son estimados. Empiezan con una velocidad supuesta y se afinan solos con los viajes que se van compartiendo.
- Si nadie comparte, no hay camión que ver. Pásala a quien use el RUTA.
- RUTA no publica los horarios de las alimentadoras. La app supone que se esperan más que una línea, y puede que a esa hora ya no pasen.
- Los avisos los manda tu teléfono cuando puede, no al instante. Si lo reinicias, vuelven al abrir la app.
- Muchas paradas de alimentadora no tienen nombre oficial. Les pusimos el de la esquina, y alguna puede estar mal.
- El ramal a Limones de la Línea 2 todavía no está.
- Si van dos camiones pegados, se ven como uno.
- Le ponemos límites a los camiones falsos, pero alguien muy necio todavía podría colar uno.
- Los reportes desde la parada los hace la gente y nadie los revisa. Si dice "sin confirmar", es que solo lo dijo una persona.
- Los colores de las líneas los escogimos nosotros, no son los oficiales.

¿Algo salió mal o el tiempo no cuadró? [Cuéntanos aquí](https://github.com/ItsNery/ya-viene/issues) qué línea era, en qué parada estabas y qué celular tienes.

## Es libre
El código es tuyo también: úsalo, cámbialo o llévatelo a otra ciudad. Tiene [licencia MIT](LICENSE), que solo pide conservar el aviso de autoría. Si quieres meterle mano, empieza por [DESARROLLO.md](DESARROLLO.md).

Los trazos y las paradas no son nuestros. Vienen de los mapas que publica [RUTA Puebla](https://ruta.puebla.gob.mx), © Gobierno de Puebla, y la licencia MIT no los cubre. Su página no dice bajo qué condiciones se pueden reutilizar. Nosotros simplificamos los trazos y corregimos algunos nombres. Las calles del mapa y las esquinas de las alimentadoras salen de [Overture Maps](https://overturemaps.org) y © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), con licencia ODbL. El mapa lo dibuja [MapLibre](https://maplibre.org), con licencia BSD.

Los iconos son de [Lucide](https://lucide.dev), con licencia ISC, © Lucide Contributors. La letra es [Figtree](https://github.com/erikdkennedy/figtree), con licencia [OFL](assets/fuentes/LICENSE).

Este proyecto no tiene relación con el RUTA ni con el Gobierno de Puebla.
