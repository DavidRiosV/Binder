import { describe, it, expect } from 'vitest';
import { pageSize, pagesNeeded, slotsOnPage, moveSlot, PAGE_SIZES } from '../src/lib/grid.js';

describe('grid', () => {
  it('pageSize multiplica filas por columnas', () => {
    expect(pageSize({ rows: 3, cols: 3 })).toBe(9);
    expect(pageSize({ rows: 3, cols: 4 })).toBe(12);
  });

  it('ofrece los tamaños 2x2, 3x3, 3x4 y 4x4', () => {
    expect(PAGE_SIZES.map((s) => `${s.rows}x${s.cols}`)).toEqual(['2x2', '3x3', '3x4', '4x4']);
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
