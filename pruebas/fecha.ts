// Los recorridos dependen de la fecha: cada prueba fija la suya, e importa esto antes que src/red. El reloj sigue corriendo desde ahí.
export const fija = (ms: number) => { const real = Date.now, inicio = real(); Date.now = () => ms + real() - inicio; };
