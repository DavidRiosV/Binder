// Cálculos de la cuadrícula del binder. Sin dependencias: se prueban en tests/grid.test.js.

export const PAGE_SIZES = [
  { rows: 2, cols: 2 },
  { rows: 3, cols: 3 },
  { rows: 3, cols: 4 },
  { rows: 4, cols: 4 },
];

export function pageSize(binder) {
  return binder.rows * binder.cols;
}

/** Páginas necesarias para que quepan `cardCount` cartas, nunca menos de `minPages`. */
export function pagesNeeded(cardCount, rows, cols, minPages = 1) {
  return Math.max(minPages, Math.ceil(cardCount / (rows * cols)));
}

/** Celdas de una página (índice 0 = arriba a la izquierda); los huecos vacíos son null. */
export function slotsOnPage(slots, page, size) {
  const out = new Array(size).fill(null);
  const start = page * size;
  for (const s of slots) {
    if (s.position >= start && s.position < start + size) out[s.position - start] = s;
  }
  return out;
}

/** Mueve la celda de `fromPos` a `toPos`. Si el destino está ocupado, intercambia. Devuelve solo los cambios. */
export function moveSlot(slots, fromPos, toPos) {
  if (fromPos === toPos) return [];
  const from = slots.find((s) => s.position === fromPos);
  if (!from) return [];
  const to = slots.find((s) => s.position === toPos);
  const changes = [{ id: from.id, position: toPos }];
  if (to) changes.push({ id: to.id, position: fromPos });
  return changes;
}
