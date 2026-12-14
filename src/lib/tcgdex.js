// Acceso a la API pública de TCGdex (https://tcgdex.dev). Gratis y sin clave.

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

export function cardsUrl({ lang, name, setId, page, perPage, filters }) {
  const q = new URLSearchParams();
  if (name) q.set('name', `like:${name}`);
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
export async function searchCards({ langs, name, setId, page = 1, perPage = 30, filters, filtersFor }) {
  const results = await Promise.allSettled(
    langs.map(async (lang) => {
      const f = filtersFor ? filtersFor(lang) : filters;
      if (f === null) return [];
      const list = await getJson(cardsUrl({ lang, name, setId, page, perPage, filters: f }));
      return (Array.isArray(list) ? list : []).map((c) => ({ ...c, lang }));
    }),
  );
  return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

export async function listSets(lang) {
  const sets = await getJson(`${API}/${lang}/sets`);
  return Array.isArray(sets) ? sets : [];
}

export async function getSet(lang, id) {
  return getJson(`${API}/${lang}/sets/${encodeURIComponent(id)}`);
}

export async function getCard(lang, id) {
  return getJson(`${API}/${lang}/cards/${encodeURIComponent(id)}`);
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
  const set = card.set?.id ? await setInfo(lang, card.set.id) : null;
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
