# Planeador de viaje (en pausa)

Prototipo de "¿a dónde vas?" con las cuatro líneas y las alimentadoras. No es parte de la app. Abre `index.html` en el navegador para probarlo: los camiones, la ubicación y los tiempos son simulados.

- `plan.js`: el planeador. Prefiere menos transbordos y menos caminata antes que ahorrar un par de minutos.
- `red.js`: recorridos, paradas y lugares.

## Lo que falta

- Encuentra ruta en 189 de 200 viajes al azar. Los otros 11 siguen sin resolverse.
- Elige como si todas las rutas pasaran igual de seguido. Debería ganar la que ya viene cerca.
- Las caminatas son en línea recta más un 25 %, no siguen las calles.
- Las velocidades son supuestas: 17 km/h en las líneas y 13 km/h en las alimentadoras.

## De dónde salen los datos

Los recorridos vienen de ruta.puebla.gob.mx. Los nombres de calles y lugares vienen de Overture Maps y de los colaboradores de OpenStreetMap (ODbL), así que `red.js` conserva esa licencia y no la MIT del resto del repo.
