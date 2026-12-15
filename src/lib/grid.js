// Cálculos de la cuadrícula del binder. Sin dependencias: se prueban en tests/grid.test.js.

// Distribuciones de página: columnas × filas
export const PAGE_SIZES = [
  { cols: 2, rows: 2 },
  { cols: 3, rows: 3 },
  { cols: 4, rows: 3 },
  { cols: 4, rows: 4 },
  { cols: 4, rows: 5 },
  { cols: 5, rows: 4 },
  { cols: 5, rows: 5 },
  { cols: 6, rows: 6 },
];

/** Páginas que necesita el binder al cambiar de distribución, sin perder cartas ni huecos. */
export function pagesForLayout(slots, oldBinder, rows, cols) {
  const maxPos = slots.reduce((m, s) => Math.max(m, s.position), -1);
  const capacity = oldBinder.pages * oldBinder.rows * oldBinder.cols;
  return Math.max(1, Math.ceil((maxPos + 1) / (rows * cols)), Math.ceil(capacity / (rows * cols)));
}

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

/**
 * Vistas del álbum. A doble página: [portada, 0], [1, 2], [3, 4]…; en móvil: [portada], [0], [1]…
 * Los números son páginas de datos (desde 0); null es una página en blanco al final.
 */
export function spreads(pages, twoUp) {
  if (!twoUp) return [['cover'], ...Array.from({ length: pages }, (_, i) => [i])];
  const out = [['cover', 0]];
  for (let p = 1; p < pages; p += 2) out.push([p, p + 1 < pages ? p + 1 : null]);
  return out;
}

export function spreadOfPage(page, twoUp) {
  return twoUp ? Math.floor((page + 1) / 2) : page + 1;
}

/** Las primeras `count` posiciones libres desde `start` (sin límite: el binder crece si hace falta). */
export function freePositions(slots, count, start = 0) {
  const used = new Set(slots.map((s) => s.position));
  const out = [];
  for (let p = start; out.length < count; p++) if (!used.has(p)) out.push(p);
  return out;
}

/** Quitar un hueco vacío: todo lo que viene detrás retrocede una posición. Devuelve los cambios. */
export function closeGap(slots, position) {
  if (slots.some((s) => s.position === position)) return [];
  return slots.filter((s) => s.position > position)
    .sort((a, b) => a.position - b.position)
    .map((s) => ({ id: s.id, position: s.position - 1 }));
}

/** Insertar un hueco justo después de `position`: lo que viene detrás avanza una posición. */
export function openGap(slots, position) {
  return slots.filter((s) => s.position > position)
    .sort((a, b) => b.position - a.position)
    .map((s) => ({ id: s.id, position: s.position + 1 }));
}

/** Mover la página `from` a la posición `to` (las demás se corren). Devuelve los cambios de posición. */
export function movePage(slots, from, to, size) {
  if (from === to) return [];
  const pageOf = (p) => {
    if (p === from) return to;
    if (from < to && p > from && p <= to) return p - 1;
    if (from > to && p >= to && p < from) return p + 1;
    return p;
  };
  return slots
    .map((s) => {
      const p = Math.floor(s.position / size);
      const np = pageOf(p);
      return np === p ? null : { id: s.id, position: np * size + (s.position % size) };
    })
    .filter(Boolean);
}

/** Borrar la página `page`: devuelve las celdas que se quitan y los cambios de las de detrás (retroceden una página). */
export function deletePage(slots, page, size) {
  const start = page * size;
  const end = start + size;
  const removed = slots.filter((s) => s.position >= start && s.position < end);
  const changes = slots.filter((s) => s.position >= end)
    .sort((a, b) => a.position - b.position)
    .map((s) => ({ id: s.id, position: s.position - size }));
  return { removed, changes };
}
