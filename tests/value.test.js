import { describe, it, expect } from 'vitest';
import { binderValue, formatEur } from '../src/lib/value.js';

describe('valor', () => {
  const slots = [
    { kind: 'card', owned: true, price_eur: 10.5 },
    { kind: 'card', owned: false, price_eur: 4 },
    { kind: 'card', owned: true, price_eur: null },
    { kind: 'photo', owned: false, price_paid: 30 },
  ];
  it('suma lo que tienes y lo que valdría completo', () => {
    expect(binderValue(slots)).toEqual({ owned: 10.5, complete: 14.5, priced: 2, cards: 3 });
  });
  it('formatea en euros', () => {
    expect(formatEur(12345.5)).toMatch(/12\.345,50\s€/);
    expect(formatEur(null)).toBe('—');
  });
});
