/** Si la versión `a` es anterior a `b`. Con números mal escritos dice que no, para no molestar por error. */
export function esMenor(a: string, b: string) {
  if (![a, b].every((x) => /^\d+\.\d+\.\d+$/.test(x))) return false;
  const x = a.split('.').map(Number), y = b.split('.').map(Number), i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] < y[i];
}
