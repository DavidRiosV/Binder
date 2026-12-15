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

import { cardDetails, filterParams } from '../src/lib/tcgdex.js';

describe('detalles de carta', () => {
  const card = {
    id: 'sv03.5-025', localId: '025', name: 'Pikachu', rarity: 'Common', category: 'Pokemon', types: ['Lightning'],
    illustrator: 'Naoyo Kimura', dexId: [25], set: { id: 'sv03.5', name: '151' },
    pricing: { cardmarket: { trend: 0.17, avg: 0.2, 'trend-holo': 0.78 } },
  };
  it('extrae set, año, rareza, tipo, artista, Pokédex y precio de Cardmarket', () => {
    const d = cardDetails(card, { releaseDate: '2023-09-22' });
    expect(d).toMatchObject({ set_id: 'sv03.5', set_name: '151', year: 2023, rarity: 'Common', category: 'Pokemon', types: ['Lightning'], illustrator: 'Naoyo Kimura', dex_ids: [25], price_eur: 0.17 });
    expect(d.details_at).toBeTruthy();
    expect(d.price_updated_at).toBeTruthy();
  });
  it('sin precio de Cardmarket deja el precio vacío', () => {
    const d = cardDetails({ ...card, pricing: null }, null);
    expect(d.price_eur).toBeNull();
    expect(d.year).toBeNull();
  });
  it('usa la tendencia holo si no hay normal', () => {
    expect(cardDetails({ ...card, pricing: { cardmarket: { 'trend-holo': 3 } } }, null).price_eur).toBe(3);
  });
  it('filterParams traduce filtros a la sintaxis de TCGdex', () => {
    const q = filterParams({ dexId: 778, rarity: 'Rara', type: 'Agua', category: 'Pokémon', illustrator: 'Kimura', setId: 'sv01' });
    expect(q).toEqual({ dexId: 'eq:778', rarity: 'eq:Rara', types: 'eq:Agua', category: 'eq:Pokémon', illustrator: 'like:Kimura', 'set.id': 'eq:sv01' });
  });
});

import { typeColor, cardsUrl as cardsUrl2 } from '../src/lib/tcgdex.js';

describe('typeColor', () => {
  it('reconoce tipos en varios idiomas', () => {
    expect(typeColor('Fuego')).toBe(typeColor('Fire'));
    expect(typeColor('炎')).toBe(typeColor('Fire'));
    expect(typeColor('Agua')).not.toBe(typeColor('Fuego'));
  });
  it('da un color neutro a lo desconocido', () => {
    expect(typeColor('Xyz')).toMatch(/^#/);
  });
});

describe('cardsUrl con orden', () => {
  it('añade sort:field y sort:order', () => {
    const u = decodeURIComponent(cardsUrl2({ lang: 'es', page: 1, sort: { field: 'name', order: 'DESC' } }));
    expect(u).toContain('sort:field=name');
    expect(u).toContain('sort:order=DESC');
  });
});

import { typeLabel, rarityLabel } from '../src/lib/tcgdex.js';

describe('typeLabel y rarityLabel', () => {
  it('traduce tipos al español', () => {
    expect(typeLabel('Psychic')).toBe('Psíquico');
    expect(typeLabel('炎')).toBe('Fuego');
    expect(typeLabel('Rarísimo')).toBe('Rarísimo');
  });
  it('oculta la rareza None y traduce las comunes', () => {
    expect(rarityLabel('None')).toBeNull();
    expect(rarityLabel(null)).toBeNull();
    expect(rarityLabel('Double rare')).toBe('Rara doble');
    expect(rarityLabel('Común')).toBe('Común');
  });
});

import { TYPE_LIST, typeIndex, typeFilterValue } from '../src/lib/tcgdex.js';

describe('lista de tipos', () => {
  it('tiene los 11 tipos en orden', () => {
    expect(TYPE_LIST.map((t) => t.key)).toEqual(['grass', 'fire', 'water', 'lightning', 'psychic', 'fighting', 'darkness', 'metal', 'colorless', 'dragon', 'fairy']);
    expect(typeIndex('Fuego')).toBe(1);
  });
  it('elige el nombre del tipo que usa el idioma, o el inglés si no aparece', () => {
    expect(typeFilterValue(1, ['Agua', 'Fuego'])).toBe('Fuego');
    expect(typeFilterValue(1, [])).toBe('Fire');
  });
});

import { altImageUrls } from '../src/lib/tcgdex.js';

describe('altImageUrls (imágenes de respaldo para cartas asiáticas)', () => {
  const base = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc';
  it('japonés: set sin guiones y número con y sin ceros', () => {
    expect(altImageUrls('ja', 'SV2a-025')).toEqual([`${base}/SV2a/SV2a_025_R_JP_LG.png`, `${base}/SV2a/SV2a_25_R_JP_LG.png`]);
    expect(altImageUrls('ja', 'SV-P-188')).toEqual([`${base}/SVP/SVP_188_R_JP_LG.png`]);
  });
  it('chino tradicional y coreano usan la impresión japonesa del mismo set', () => {
    expect(altImageUrls('zh-tw', 'SV10-001')[0]).toBe(`${base}/SV10/SV10_001_R_JP_LG.png`);
    // Coreano: primero la foto oficial coreana, luego la japonesa
    expect(altImageUrls('ko', 'SV6-010')[0]).toMatch(/pokemoncard\.co\.kr.*\/SV\/SV6\/SV6_010\.webp$/);
    expect(altImageUrls('ko', 'SV6-010')[1]).toBe(`${base}/SV6/SV6_010_R_JP_LG.png`);
  });
  it('nada para otros idiomas o ids raros', () => {
    expect(altImageUrls('zh-cn', 'CSV9C-001')).toEqual(['https://tcg.mik.moe/static/img/CSV9C/001.png']);
    expect(altImageUrls('xx', 'CSV9C-001')).toEqual([]);
    expect(altImageUrls('es', 'mep-059')).toEqual([
      'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MEP/MEP_059_R_ES_LG.png',
      'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MEP/MEP_59_R_ES_LG.png',
      'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MEP/MEP_059_R_EN_LG.png',
      'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/MEP/MEP_59_R_EN_LG.png',
    ]);
    expect(altImageUrls('ja', 'raro')).toEqual([]);
  });
});

import { koreanImageUrls } from '../src/lib/tcgdex.js';
describe('imágenes coreanas', () => {
  it('construye la URL oficial a partir del código japonés', () => {
    expect(koreanImageUrls('SV4a', 341)[0]).toMatch(/wmimages\/SV\/SV4a\/SV4a_341\.webp$/);
    expect(koreanImageUrls('SV4a', 341)[1]).toMatch(/\/SV\/SV4A\/SV4A_341\.webp$/);
    expect(koreanImageUrls('S11', 50)).toHaveLength(1);
    expect(koreanImageUrls('S11', 50)[0]).toMatch(/\/S\/S11\/S11_050\.webp$/);
    expect(koreanImageUrls('M4', 13)[0]).toMatch(/\/MEGA\/M4\/M4_013\.webp$/);
    expect(koreanImageUrls('SM7b', 38)[1]).toMatch(/\/SM\/SM7B\/SM7B_038\.webp$/);
    expect(koreanImageUrls('XY1', 1)).toEqual([]);
  });
});
