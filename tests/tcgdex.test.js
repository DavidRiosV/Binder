import { describe, it, expect, vi, afterEach } from 'vitest';
import { LANGS, imageUrl, cardsUrl, searchCards, langLabel } from '../src/lib/tcgdex.js';

afterEach(() => vi.unstubAllGlobals());

describe('tcgdex', () => {
  it('incluye chino tradicional y simplificado, japonés y coreano', () => {
    const codes = LANGS.map((l) => l.code);
    for (const c of ['en', 'es', 'ja', 'ko', 'zh-tw', 'zh-cn']) expect(codes).toContain(c);
    expect(langLabel('zh-cn')).toBe('Chino simplificado');
    expect(langLabel('zh-tw')).toBe('Chino tradicional');
  });

  it('imageUrl añade calidad y formato, y devuelve null si la carta no tiene imagen', () => {
    expect(imageUrl('https://assets.tcgdex.net/en/swsh/swsh3/136')).toBe('https://assets.tcgdex.net/en/swsh/swsh3/136/low.webp');
    expect(imageUrl('https://assets.tcgdex.net/en/swsh/swsh3/136', 'high')).toBe('https://assets.tcgdex.net/en/swsh/swsh3/136/high.webp');
    expect(imageUrl(undefined)).toBeNull();
    expect(imageUrl('')).toBeNull();
  });

  it('cardsUrl codifica nombre, idioma y paginación', () => {
    const url = cardsUrl({ lang: 'zh-cn', name: '皮卡丘', page: 2, perPage: 30 });
    expect(url.startsWith('https://api.tcgdex.net/v2/zh-cn/cards?')).toBe(true);
    const q = new URL(url).searchParams;
    expect(q.get('name')).toBe('like:皮卡丘');
    expect(q.get('pagination:page')).toBe('2');
    expect(q.get('pagination:itemsPerPage')).toBe('30');
  });

  it('cardsUrl filtra por expansión con coincidencia exacta', () => {
    const q = new URL(cardsUrl({ lang: 'en', setId: 'sv03.5' })).searchParams;
    expect(q.get('set.id')).toBe('eq:sv03.5');
    expect(q.get('name')).toBeNull();
  });

  it('searchCards marca cada resultado con su idioma y busca en varios idiomas', async () => {
    const fetchMock = vi.fn(async (url) => ({
      ok: true,
      json: async () => [{ id: url.includes('/ja/') ? 'ja-1' : 'en-1', localId: '1', name: 'x' }],
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await searchCards({ langs: ['en', 'ja'], name: 'pika' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.map((c) => [c.id, c.lang])).toEqual([['en-1', 'en'], ['ja-1', 'ja']]);
  });

  it('searchCards ignora un idioma que falla y devuelve el resto', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => (url.includes('/ko/')
      ? { ok: false, status: 500, json: async () => ({}) }
      : { ok: true, json: async () => [{ id: 'en-1', localId: '1', name: 'x' }] })));
    const res = await searchCards({ langs: ['en', 'ko'], name: 'pika' });
    expect(res.map((c) => c.id)).toEqual(['en-1']);
  });
});
