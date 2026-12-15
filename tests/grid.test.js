import { describe, it, expect } from 'vitest';
import { pageSize, pagesNeeded, slotsOnPage, moveSlot, PAGE_SIZES, pagesForLayout } from '../src/lib/grid.js';

describe('grid', () => {
  it('pageSize multiplica filas por columnas', () => {
    expect(pageSize({ rows: 3, cols: 3 })).toBe(9);
    expect(pageSize({ rows: 3, cols: 4 })).toBe(12);
  });

  it('ofrece las distribuciones de 2×2 a 6×6 (columnas × filas)', () => {
    expect(PAGE_SIZES.map((s) => `${s.cols}x${s.rows}`)).toEqual(['2x2', '3x3', '4x3', '4x4', '4x5', '5x4', '5x5', '6x6']);
  });

  it('pagesForLayout mantiene todas las cartas al cambiar de distribución', () => {
    const slots = [{ position: 0 }, { position: 40 }];
    expect(pagesForLayout(slots, { pages: 5, rows: 3, cols: 3 }, 2, 2)).toBe(12);
    expect(pagesForLayout(slots, { pages: 5, rows: 3, cols: 3 }, 6, 6)).toBe(2);
    expect(pagesForLayout([], { pages: 1, rows: 2, cols: 2 }, 6, 6)).toBe(1);
  });

  it('pagesNeeded crece para que quepan todas las cartas de un master set', () => {
    expect(pagesNeeded(165, 3, 3, 1)).toBe(19);
    expect(pagesNeeded(9, 3, 3, 1)).toBe(1);
    expect(pagesNeeded(10, 3, 3, 1)).toBe(2);
    expect(pagesNeeded(0, 3, 3, 5)).toBe(5);
    expect(pagesNeeded(20, 3, 3, 10)).toBe(10);
  });

  it('slotsOnPage devuelve la página con huecos vacíos a null', () => {
    const slots = [{ id: 'a', position: 0 }, { id: 'b', position: 4 }, { id: 'c', position: 9 }];
    expect(slotsOnPage(slots, 0, 9).map((s) => s && s.id)).toEqual(['a', null, null, null, 'b', null, null, null, null]);
    expect(slotsOnPage(slots, 1, 9)[0].id).toBe('c');
    expect(slotsOnPage(slots, 1, 9)).toHaveLength(9);
  });

  it('moveSlot a un hueco vacío solo cambia la carta movida', () => {
    const slots = [{ id: 'a', position: 0 }, { id: 'b', position: 1 }];
    expect(moveSlot(slots, 0, 5)).toEqual([{ id: 'a', position: 5 }]);
  });

  it('moveSlot sobre una celda ocupada intercambia las dos', () => {
    const slots = [{ id: 'a', position: 0 }, { id: 'b', position: 12 }];
    expect(moveSlot(slots, 0, 12)).toEqual([{ id: 'a', position: 12 }, { id: 'b', position: 0 }]);
  });

  it('moveSlot sin carta de origen o a la misma posición no cambia nada', () => {
    const slots = [{ id: 'a', position: 0 }];
    expect(moveSlot(slots, 3, 4)).toEqual([]);
    expect(moveSlot(slots, 0, 0)).toEqual([]);
  });
});

import { spreads, spreadOfPage } from '../src/lib/grid.js';

describe('álbum a doble página', () => {
  it('la primera doble página es la portada más la página 1', () => {
    expect(spreads(5, true)).toEqual([['cover', 0], [1, 2], [3, 4]]);
  });
  it('si sobra una página, la de la derecha queda vacía', () => {
    expect(spreads(4, true)).toEqual([['cover', 0], [1, 2], [3, null]]);
  });
  it('en móvil se ve una página cada vez, empezando por la portada', () => {
    expect(spreads(3, false)).toEqual([['cover'], [0], [1], [2]]);
  });
  it('spreadOfPage encuentra en qué vista está una página', () => {
    expect(spreadOfPage(0, true)).toBe(0);
    expect(spreadOfPage(1, true)).toBe(1);
    expect(spreadOfPage(2, true)).toBe(1);
    expect(spreadOfPage(3, true)).toBe(2);
    expect(spreadOfPage(0, false)).toBe(1);
    expect(spreadOfPage(4, false)).toBe(5);
  });
});

import { freePositions, closeGap } from '../src/lib/grid.js';

describe('freePositions', () => {
  it('devuelve los huecos libres a partir de una posición', () => {
    const slots = [{ position: 9 }, { position: 11 }];
    expect(freePositions(slots, 3, 9)).toEqual([10, 12, 13]);
  });
  it('empieza en 0 por defecto', () => {
    expect(freePositions([{ position: 0 }], 2)).toEqual([1, 2]);
  });
});

describe('closeGap', () => {
  it('mueve una posición atrás todo lo que hay después del hueco', () => {
    const slots = [{ id: 'a', position: 1 }, { id: 'b', position: 4 }, { id: 'c', position: 6 }];
    expect(closeGap(slots, 3)).toEqual([{ id: 'b', position: 3 }, { id: 'c', position: 5 }]);
  });
  it('no hace nada si el hueco está ocupado', () => {
    expect(closeGap([{ id: 'a', position: 3 }, { id: 'b', position: 5 }], 3)).toEqual([]);
  });
});

import { openGap } from '../src/lib/grid.js';

describe('openGap', () => {
  it('mueve una posición adelante todo lo que hay después', () => {
    const slots = [{ id: 'a', position: 1 }, { id: 'b', position: 4 }, { id: 'c', position: 6 }];
    expect(openGap(slots, 3)).toEqual([{ id: 'c', position: 7 }, { id: 'b', position: 5 }]);
  });
});

import { movePage, deletePage } from '../src/lib/grid.js';

describe('movePage y deletePage', () => {
  const size = 4;
  const slots = [{ id: 'a', position: 0 }, { id: 'b', position: 5 }, { id: 'c', position: 9 }, { id: 'd', position: 13 }];
  it('mueve una página hacia delante y las de en medio retroceden', () => {
    expect(movePage(slots, 0, 2, size)).toEqual([{ id: 'a', position: 8 }, { id: 'b', position: 1 }, { id: 'c', position: 5 }]);
  });
  it('mueve una página hacia atrás', () => {
    expect(movePage(slots, 3, 1, size)).toEqual([{ id: 'b', position: 9 }, { id: 'c', position: 13 }, { id: 'd', position: 5 }]);
  });
  it('borra una página y corre las siguientes', () => {
    const r = deletePage(slots, 1, size);
    expect(r.removed.map((s) => s.id)).toEqual(['b']);
    expect(r.changes).toEqual([{ id: 'c', position: 5 }, { id: 'd', position: 9 }]);
  });
});
