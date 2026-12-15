// Acceso a la API pública de TCGdex (https://tcgdex.dev). Gratis y sin clave.
// El chino simplificado sale de tcg.mik.moe (TCGdex no tiene sus cartas).
import { cnSearch, cnSets, cnSet, cnCard, cnImageUrls } from './mikmoe.js';

const API = 'https://api.tcgdex.net/v2';

export const LANGS = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'Inglés' },
  { code: 'ja', label: 'Japonés' },
  { code: 'ko', label: 'Coreano' },
  { code: 'zh-tw', label: 'Chino tradicional' },
  { code: 'zh-cn', label: 'Chino simplificado' },
  { code: 'fr', label: 'Francés' },
  { code: 'de', label: 'Alemán' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt', label: 'Portugués' },
];

export function langLabel(code) {
  return LANGS.find((l) => l.code === code)?.label ?? code;
}

/** URL de la imagen de una carta, o null si TCGdex no tiene imagen (pasa a menudo en chino y coreano). */
export function imageUrl(base, quality = 'low') {
  if (!base) return null;
  return `${base}/${quality}.webp`;
}

/** Filtros de búsqueda con la sintaxis de TCGdex. */
export function filterParams({ dexId, rarity, type, category, illustrator, setId } = {}) {
  const q = {};
  if (dexId) q.dexId = `eq:${dexId}`;
  if (rarity) q.rarity = `eq:${rarity}`;
  if (type) q.types = `eq:${type}`;
  if (category) q.category = `eq:${category}`;
  if (illustrator) q.illustrator = `like:${illustrator}`;
  if (setId) q['set.id'] = `eq:${setId}`;
  return q;
}

export function cardsUrl({ lang, name, setId, page, perPage, filters, sort }) {
  const q = new URLSearchParams();
  if (name) q.set('name', `like:${name}`);
  if (sort?.field) { q.set('sort:field', sort.field); q.set('sort:order', sort.order ?? 'ASC'); }
  for (const [k, v] of Object.entries(filterParams({ setId, ...filters }))) q.set(k, v);
  if (page) {
    q.set('pagination:page', String(page));
    q.set('pagination:itemsPerPage', String(perPage ?? 30));
  }
  return `${API}/${lang}/cards?${q.toString()}`;
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TCGdex ${res.status}`);
  return res.json();
}

/** Busca en varios idiomas a la vez. Un idioma que falla no rompe la búsqueda. */
export async function searchCards({ langs, name, setId, page = 1, perPage = 30, filters, filtersFor, sort }) {
  const results = await Promise.allSettled(
    langs.map(async (lang) => {
      const f = filtersFor ? filtersFor(lang) : filters;
      if (f === null) return [];
      if (lang === 'zh-cn') return cnSearch({ name, setId, page, perPage, filters: f ?? {} });
      const list = await getJson(cardsUrl({ lang, name, setId, page, perPage, filters: f, sort }));
      return (Array.isArray(list) ? list : []).map((c) => ({ ...c, lang }));
    }),
  );
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

export async function listSets(lang) {
  if (lang === 'zh-cn') return cnSets();
  const sets = await getJson(`${API}/${lang}/sets`);
  return Array.isArray(sets) ? sets : [];
}

export async function getSet(lang, id) {
  if (lang === 'zh-cn') return cnSet(id);
  return getJson(`${API}/${lang}/sets/${encodeURIComponent(id)}`);
}

export async function getCard(lang, id) {
  if (lang === 'zh-cn') return cnCard(id);
  try {
    return await getJson(`${API}/${lang}/cards/${encodeURIComponent(id)}`);
  } catch (err) {
    // Las cartas coreanas que no están en TCGdex se guardan con el código japonés (mismo set y número):
    // sus datos salen de la impresión japonesa, pero sin su foto ni su precio de Cardmarket.
    if (lang !== 'ko') throw err;
    const ja = await getJson(`${API}/ja/cards/${encodeURIComponent(id)}`);
    return { ...ja, image: undefined, pricing: undefined, mirror: 'ja' };
  }
}

// --- Detalles de una carta (para guardarlos en la celda) ---

const setCache = new Map();

/** Datos de la expansión (fecha de salida). Se guarda en memoria y en el navegador. */
export async function setInfo(lang, id) {
  const key = `${lang}/${id}`;
  if (setCache.has(key)) return setCache.get(key);
  const lsKey = `binder:set:${key}`;
  try {
    const cached = JSON.parse(localStorage.getItem(lsKey) ?? 'null');
    if (cached) { setCache.set(key, cached); return cached; }
  } catch { /* nada */ }
  const p = getSet(lang, id).then((s) => {
    const info = { id: s.id, name: s.name, releaseDate: s.releaseDate ?? null, total: s.cardCount?.total ?? null };
    try { localStorage.setItem(lsKey, JSON.stringify(info)); } catch { /* nada */ }
    return info;
  }).catch(() => null);
  setCache.set(key, p);
  return p;
}

/** Convierte una carta completa de TCGdex en las columnas que guardamos en la celda. */
export function cardDetails(card, set) {
  const cm = card.pricing?.cardmarket ?? null;
  const price = cm ? (cm.trend ?? cm.avg ?? cm['trend-holo'] ?? cm['avg-holo'] ?? null) : null;
  const now = new Date().toISOString();
  return {
    set_id: card.set?.id ?? null,
    set_name: card.set?.name ?? null,
    year: set?.releaseDate ? Number(set.releaseDate.slice(0, 4)) : null,
    rarity: card.rarity ?? null,
    category: card.category ?? null,
    types: card.types ?? null,
    illustrator: card.illustrator ?? null,
    dex_ids: card.dexId ?? null,
    price_eur: price == null ? null : Math.round(price * 100) / 100,
    price_updated_at: now,
    details_at: now,
  };
}

/** Descarga la carta y su expansión y devuelve los detalles listos para guardar. */
export async function fetchDetails(lang, id) {
  const card = await getCard(lang, id);
  const set = card.set?.id ? await setInfo(card.mirror ?? lang, card.set.id) : null;
  return { ...cardDetails(card, set), card_image: card.image ?? null };
}

const optionsCache = new Map();

/** Opciones de filtro de un idioma: rarezas, tipos y categorías (cada idioma las nombra a su manera). */
export async function filterOptions(lang) {
  if (optionsCache.has(lang)) return optionsCache.get(lang);
  const p = Promise.all(['rarities', 'types', 'categories'].map((k) => getJson(`${API}/${lang}/${k}`).catch(() => [])))
    .then(([rarities, types, categories]) => ({ rarities, types, categories }));
  optionsCache.set(lang, p);
  return p;
}

const setsByDate = new Map();

/** Expansiones de un idioma, de la más nueva a la más antigua. */
export function listSetsNewest(lang) {
  if (lang === 'zh-cn') return cnSets().then((s) => s.slice().reverse());
  if (!setsByDate.has(lang)) {
    setsByDate.set(lang, getJson(`${API}/${lang}/sets?sort:field=releaseDate&sort:order=DESC`)
      .then((s) => (Array.isArray(s) ? s : []))
      .catch((err) => { setsByDate.delete(lang); throw err; }));
  }
  return setsByDate.get(lang);
}

const cardCache = new Map();

/** Carta completa (precio, rareza…) guardada en memoria para no pedirla dos veces. */
export function cardCached(lang, id) {
  const key = `${lang}/${id}`;
  if (!cardCache.has(key)) cardCache.set(key, getCard(lang, id).catch((err) => { cardCache.delete(key); throw err; }));
  return cardCache.get(key);
}

/** Precio de tendencia en Cardmarket (EUR) de una carta completa, o null. */
export function cardPrice(card) {
  const cm = card?.pricing?.cardmarket;
  if (!cm) return null;
  return cm.trend ?? cm.avg ?? cm['trend-holo'] ?? cm['avg-holo'] ?? null;
}

const TYPE_COLORS = [
  ['#6aa84f', ['grass', 'planta', 'plante', 'pflanze', 'erba', 'grama', '草', '풀']],
  ['#e4572e', ['fire', 'fuego', 'feu', 'feuer', 'fuoco', 'fogo', '炎', '火', '불꽃']],
  ['#2e86ab', ['water', 'agua', 'eau', 'wasser', 'acqua', 'água', '水', '물']],
  ['#f2c230', ['lightning', 'rayo', 'électrique', 'elektro', 'lampo', 'elétrico', '雷', '電', '번개']],
  ['#9b59b6', ['psychic', 'psíquico', 'psy', 'psycho', 'psico', '超', '초']],
  ['#b5651d', ['fighting', 'lucha', 'combat', 'kampf', 'lotta', 'luta', '闘', '鬥', '斗', '격투']],
  ['#2c3e50', ['darkness', 'oscura', 'obscurité', 'finsternis', 'oscurità', 'escuridão', '悪', '惡', '恶', '악']],
  ['#95a5a6', ['metal', 'métal', '鋼', '钢', '강철']],
  ['#d9d9d9', ['colorless', 'incolora', 'incolore', 'farblos', 'incolor', '無色', '无色', '무색']],
  ['#c9a227', ['dragon', 'dragón', 'drache', 'drago', 'dragão', 'ドラゴン', '龍', '龙', '드래곤']],
  ['#f19cbb', ['fairy', 'hada', 'fée', 'fee', 'folletto', 'fada', 'フェアリー', '妖精', '페어리']],
];

const TYPE_ES = ['Planta', 'Fuego', 'Agua', 'Rayo', 'Psíquico', 'Lucha', 'Oscuro', 'Metálico', 'Incoloro', 'Dragón', 'Hada'];

/** Nombre en español de un tipo de energía venga en el idioma que venga. */
export function typeLabel(name) {
  const n = String(name ?? '').toLowerCase();
  const i = TYPE_COLORS.findIndex(([, names]) => names.includes(n));
  return i >= 0 ? TYPE_ES[i] : name;
}

const RARITY_ES = {
  'common': 'Común', 'uncommon': 'Infrecuente', 'rare': 'Rara', 'rare holo': 'Rara holo', 'double rare': 'Rara doble',
  'ultra rare': 'Ultra rara', 'illustration rare': 'Rara ilustración', 'special illustration rare': 'Rara ilustración especial',
  'hyper rare': 'Hiper rara', 'secret rare': 'Rara secreta', 'shiny rare': 'Rara variocolor', 'shiny ultra rare': 'Ultra rara variocolor',
  'ace spec rare': 'AS TÁCTICO', 'promo': 'Promo', 'holo rare': 'Rara holo', 'rare holo v': 'Rara holo V', 'rare holo vmax': 'Rara holo VMAX',
  'amazing rare': 'Rara asombrosa', 'radiant rare': 'Rara radiante', 'black white rare': 'Rara blanca y negra', 'mega hyper rare': 'Mega hiper rara',
};

/** Rareza para mostrar: traduce las inglesas más comunes y oculta «None». */
export function rarityLabel(r) {
  if (!r || /^none$/i.test(r)) return null;
  return RARITY_ES[r.toLowerCase()] ?? r;
}

/** Color de un tipo de energía, venga en el idioma que venga. */
export function typeColor(name) {
  const n = String(name ?? '').toLowerCase();
  return TYPE_COLORS.find(([, names]) => names.includes(n))?.[0] ?? '#7f8aa3';
}

const TYPE_KEYS = ['grass', 'fire', 'water', 'lightning', 'psychic', 'fighting', 'darkness', 'metal', 'colorless', 'dragon', 'fairy'];
const TYPE_EN = ['Grass', 'Fire', 'Water', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal', 'Colorless', 'Dragon', 'Fairy'];

/** Los 11 tipos de energía, siempre en el mismo orden. */
export const TYPE_LIST = TYPE_KEYS.map((key, i) => ({ key, label: TYPE_ES[i], en: TYPE_EN[i], color: TYPE_COLORS[i][0] }));

/** Posición de un tipo (en cualquier idioma) en TYPE_LIST, o -1. */
export function typeIndex(name) {
  const n = String(name ?? '').toLowerCase();
  return TYPE_COLORS.findIndex(([, names]) => names.includes(n));
}

/** Texto con el que filtrar un tipo en un idioma: el que usa ese idioma si existe, si no el inglés. */
export function typeFilterValue(i, langTypes = []) {
  return langTypes.find((t) => typeIndex(t) === i) ?? TYPE_EN[i];
}

const LIMITLESS = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc';

/**
 * Imágenes de respaldo (Limitless TCG) cuando TCGdex no tiene foto.
 * Japonés: la carta misma. Chino tradicional y coreano: sus sets copian los japoneses (mismo código y número),
 * así que se usa la impresión japonesa, que tiene la misma ilustración.
 */
const WESTERN = ['en', 'es', 'fr', 'de', 'it', 'pt'];
const LIMITLESS_INTL = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci';

export function altImageUrls(lang, cardId) {
  if (lang === 'zh-cn') return cnImageUrls(cardId);
  const m = /^(.+)-(\d+)$/.exec(String(cardId ?? ''));
  if (!m) return [];
  const n = Number(m[2]);
  const nums = [...new Set([String(n).padStart(3, '0'), String(n)])];
  if (['ja', 'zh-tw', 'ko'].includes(lang)) {
    const set = m[1].replace(/-/g, '');
    const jp = nums.map((x) => `${LIMITLESS}/${set}/${set}_${x}_R_JP_LG.png`);
    const ko = lang === 'ko' ? koreanImageUrls(m[1], n) : [];
    return [...ko, ...jp];
  }
  // Cartas internacionales sin foto en TCGdex (p. ej. promos MEP recientes): Limitless usa el mismo código en mayúsculas
  if (WESTERN.includes(lang)) {
    const set = m[1].replace(/-/g, '').toUpperCase();
    const langs = [...new Set([lang.toUpperCase(), 'EN'])];
    return langs.flatMap((l) => nums.map((x) => `${LIMITLESS_INTL}/${set}/${set}_${x}_R_${l}_LG.png`));
  }
  return [];
}

const KO_IMAGES = 'https://pokemoncard.co.kr/public-assets/home/data/cards.image_www/data/wmimages';

/**
 * Foto oficial coreana (pokemoncard.co.kr). Usa el mismo código de set que la japonesa:
 * SV4a-341 → SV/SV4a/SV4a_341.webp, S11-50 → S/S11/S11_050, M4-13 → MEGA/M4/M4_013, SM6-14 → SM/SM6/SM6_014.
 */
export function koreanImageUrls(setId, number) {
  const code = String(setId ?? '');
  const series = /^SV/i.test(code) ? 'SV' : /^SM/i.test(code) ? 'SM' : /^S\d/i.test(code) ? 'S' : /^M\d/i.test(code) ? 'MEGA' : null;
  if (!series || !Number.isFinite(number)) return [];
  // Algunos sets coreanos van en mayúsculas (SM7b → SM7B)
  return [...new Set([code, code.toUpperCase()])].map((set) => `${KO_IMAGES}/${series}/${set}/${set}_${String(number).padStart(3, '0')}.webp`);
}

/**
 * Nombre de una carta (entrenador, objeto, energía…) en otro idioma occidental.
 * Busca el texto en los demás idiomas y lee la misma carta (mismo id) en `lang`: «Agudeza de Lem» → «Clemont's Quick Wit».
 */
export async function translateCardName(text, lang) {
  if (!WESTERN.includes(lang) || !text) return null;
  const others = WESTERN.filter((l) => l !== lang);
  const hits = await searchCards({ langs: others, name: text, page: 1, perPage: 5 });
  for (const hit of hits) {
    try {
      const card = await getJson(`${API}/${lang}/cards/${encodeURIComponent(hit.id)}`);
      if (card?.name && card.name.toLowerCase() !== text.toLowerCase()) return card.name;
    } catch { /* esa carta no existe en este idioma: se prueba la siguiente */ }
  }
  return null;
}
