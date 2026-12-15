import { describe, it, expect } from 'vitest';
import { exportBinder, parseImport, parseCsv, splitCsvLine, timeAgo } from '../src/lib/binderFile.js';

describe('binderFile', () => {
  it('exporta sin ids y se vuelve a importar igual', () => {
    const data = exportBinder({ id: 'x', owner: 'u', name: 'Mimikyu', kind: 'free', rows: 3, cols: 3, pages: 2, settings: { a: 1 } },
      [{ id: 's', binder_id: 'x', owner: 'u', position: 4, kind: 'card', card_id: 'sv4a-1', owned: true }]);
    expect(data.binder.id).toBeUndefined();
    expect(data.slots[0]).toEqual({ position: 4, kind: 'card', card_id: 'sv4a-1', owned: true });
    const back = parseImport(JSON.stringify(data), 'x.json');
    expect(back.binder.name).toBe('Mimikyu');
    expect(back.slots).toHaveLength(1);
  });
  it('lee CSV con comillas, punto y coma y cantidad', () => {
    expect(splitCsvLine('a,"b, c","di ""hola"""', ',')).toEqual(['a', 'b, c', 'di "hola"']);
    const rows = parseCsv('Nombre;Idioma;Cantidad;Tengo\n"Mimikyu ex";ja;2;no\nPikachu;;;si');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ card_name: 'Mimikyu ex', card_lang: 'ja', owned: false });
    expect(rows[2]).toMatchObject({ card_name: 'Pikachu', card_lang: 'en', owned: true });
  });
  it('rechaza archivos raros', () => {
    expect(() => parseImport('{"a":1}')).toThrow();
    expect(() => parseImport('foo,bar\n1,2')).toThrow();
  });
  it('CSV crea un binder libre con el nombre del archivo', () => {
    const r = parseImport('card_id,lang\nsv4a-1,ja\n', 'Mis japonesas.csv');
    expect(r.binder).toMatchObject({ name: 'Mis japonesas', kind: 'free' });
    expect(r.slots[0]).toMatchObject({ card_id: 'sv4a-1', position: 0 });
  });
  it('tiempo relativo', () => {
    const now = Date.parse('2026-12-15T12:00:00Z');
    expect(timeAgo('2026-12-14T15:00:00Z', now)).toBe('hace 21 h');
    expect(timeAgo('2026-12-12T12:00:00Z', now)).toBe('hace 3 días');
  });
});
