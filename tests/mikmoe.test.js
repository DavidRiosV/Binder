import { describe, it, expect, vi, afterEach } from 'vitest';
import { cnImageUrls, dexFromYoren, toCard, cnSearch } from '../src/lib/mikmoe.js';

afterEach(() => vi.unstubAllGlobals());

describe('chino simplificado (tcg.mik.moe)', () => {
  it('imagen y Pokédex', () => {
    expect(cnImageUrls('CSV10C-095')).toEqual(['https://tcg.mik.moe/static/img/CSV10C/095.png']);
    expect(dexFromYoren('P0778')).toBe(778);
    expect(dexFromYoren('Y1280')).toBeNull();
  });
  it('convierte una carta de la búsqueda', () => {
    expect(toCard({ setCode: 'CSV10C', cardIndex: '095', cardName: '火箭队的谜拟丘', rarity: 'U', cardType: 'Pokemon', yorenCode: 'P0778' }))
      .toMatchObject({ id: 'CSV10C-095', localId: '095', name: '火箭队的谜拟丘', lang: 'zh-cn', dexId: [778], category: 'Pokemon' });
  });
  it('busca por nombre con POST', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ code: 200, data: { list: [{ setCode: 'MP', cardIndex: '001', cardName: '皮卡丘', yorenCode: 'P025' }] } }) }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await cnSearch({ name: '皮卡丘', page: 2, perPage: 30 });
    expect(r[0].id).toBe('MP-001');
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://tcg.mik.moe/api/v3/card/card-basic-search');
    expect(JSON.parse(opts.body)).toMatchObject({ searchText: '皮卡丘', page: 2, pageSize: 30 });
  });
});
