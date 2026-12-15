// Chino simplificado: TCGdex solo tiene las expansiones vacías, así que las cartas salen de
// Cryst's Cards Database (tcg.mik.moe), una base de datos pública de las cartas chinas (API JSON con CORS).

const API = 'https://tcg.mik.moe/api/v3';
const IMG = 'https://tcg.mik.moe/static/img';

const ENERGY = { G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal', N: 'Dragon', C: 'Colorless', Y: 'Fairy' };
const CATEGORY = { Pokemon: 'Pokemon', Trainer: 'Trainer', Energy: 'Energy' };

async function post(path, body) {
  const res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Base de cartas china ${res.status}`);
  const json = await res.json();
  if (json.code !== 200) throw new Error(`Base de cartas china: ${json.msg ?? json.code}`);
  return json.data;
}

/** Foto de la carta china. El id es «{código de set}-{número}», p. ej. CSV10C-095. */
export function cnImageUrls(cardId) {
  const m = /^(.+)-(\d+)$/.exec(String(cardId ?? ''));
  if (!m) return [];
  return [...new Set([m[2], m[2].padStart(3, '0')])].map((n) => `${IMG}/${m[1]}/${n}.png`);
}

/** «P0778» → 778 (las cartas de Pokémon llevan su número de Pokédex en el código). */
export function dexFromYoren(code) {
  const m = /^P0*(\d+)$/.exec(String(code ?? ''));
  return m ? Number(m[1]) : null;
}

export function toCard(c) {
  const dex = dexFromYoren(c.yorenCode);
  return {
    id: `${c.setCode}-${c.cardIndex}`, localId: c.cardIndex, name: c.cardName, lang: 'zh-cn',
    rarity: c.rarity, dexId: dex ? [dex] : undefined, category: CATEGORY[c.cardType] ?? c.cardType,
  };
}

let productsP = null;
/** Expansiones chinas (de la más antigua a la más nueva), con el formato de TCGdex. */
export function cnSets() {
  productsP ??= post('card/product-list', {}).then((d) => (d.list ?? []).map((s) => ({
    id: s.setId, code: s.setCode, name: s.name, releaseDate: s.releaseDate?.startsWith('0001') ? null : s.releaseDate?.slice(0, 10),
    cardCount: { total: s.cardsNum, official: s.cardsNum },
  })).sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''))).catch((err) => { productsP = null; throw err; });
  return productsP;
}

const setCache = new Map();
export function cnSet(id) {
  if (!setCache.has(id)) {
    setCache.set(id, post('card/product-detail', { setId: id }).then((d) => ({
      id: d.setId, name: d.name, releaseDate: d.releaseDate?.startsWith('0001') ? null : d.releaseDate?.slice(0, 10),
      cardCount: { total: d.cardsNum, official: d.cardsNum },
      cards: (d.cards ?? []).map(toCard),
    })).catch((err) => { setCache.delete(id); throw err; }));
  }
  return setCache.get(id);
}

/** Busca por nombre (chino o inglés); con `setId` sin nombre, lista la expansión. */
export async function cnSearch({ name, setId, page = 1, perPage = 30, filters = {} }) {
  if (!name) {
    if (!setId) return [];
    const set = await cnSet(setId);
    return set.cards.slice((page - 1) * perPage, page * perPage);
  }
  const d = await post('card/card-basic-search', { searchText: name, exact: false, unique: false, page, pageSize: perPage });
  let list = (d.list ?? []).map(toCard);
  if (setId) list = list.filter((c) => c.id.startsWith(`${setId}-`));
  if (filters.dexId) list = list.filter((c) => !c.dexId || c.dexId.includes(Number(filters.dexId)));
  return list;
}

/** Carta completa con el formato de TCGdex (sin precio: no está en Cardmarket). */
export async function cnCard(id) {
  const m = /^(.+)-(\d+)$/.exec(String(id ?? ''));
  if (!m) throw new Error('Carta china desconocida');
  const d = await post('card/card-detail', { setCode: m[1], cardIndex: m[2] });
  const sets = await cnSets().catch(() => []);
  const set = sets.find((s) => s.code === d.setCode || s.id === d.setCode);
  const dex = dexFromYoren(d.yorenCode);
  const energy = ENERGY[d.pokemonAttr?.energyType];
  return {
    id, localId: d.cardIndex, name: d.name, rarity: d.rarity, category: CATEGORY[d.cardType] ?? d.cardType,
    types: energy ? [energy] : undefined, illustrator: d.artist?.replace(/^Illus\.\s*/, '') || undefined,
    dexId: dex ? [dex] : undefined,
    set: { id: set?.id ?? d.setCode, name: set?.name ?? d.setCode, cardCount: { official: Number(d.setCardsNum) || set?.cardCount?.official || null } },
    releaseDate: d.releaseDate?.slice(0, 10),
  };
}
