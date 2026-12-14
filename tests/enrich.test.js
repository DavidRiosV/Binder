import { describe, it, expect, vi } from 'vitest';
vi.mock('../src/lib/supabase.js', () => ({ supabase: null }));
const { needsDetails } = await import('../src/lib/enrich.js');

describe('enrich', () => {
  const now = Date.parse('2026-12-14T20:00:00Z');
  it('pide detalles a cartas que nunca los tuvieron', () => {
    expect(needsDetails({ kind: 'card', card_id: 'x' }, now)).toBe(true);
  });
  it('vuelve a pedir el precio si tiene más de un día', () => {
    expect(needsDetails({ kind: 'card', card_id: 'x', details_at: 'a', price_updated_at: '2026-12-13T10:00:00Z' }, now)).toBe(true);
    expect(needsDetails({ kind: 'card', card_id: 'x', details_at: 'a', price_updated_at: '2026-12-14T10:00:00Z' }, now)).toBe(false);
  });
  it('no toca fotos', () => {
    expect(needsDetails({ kind: 'photo' }, now)).toBe(false);
  });
});
