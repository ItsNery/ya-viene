// Con el ciclo Alpha-16 de Septiembre prendido, que por ahora no corre.
import { fija } from './fecha';
fija(Date.UTC(2026, 11, 30, 6));
(globalThis as { cicloDesde?: number }).cicloDesde = Date.UTC(2026, 11, 30, 6);
