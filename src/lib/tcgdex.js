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

export function cardsUrl({ lang, name, setId, page, perPage }) {
  const q = new URLSearchParams();
  if (name) q.set('name', `like:${name}`);
  if (setId) q.set('set.id', `eq:${setId}`);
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
export async function searchCards({ langs, name, setId, page = 1, perPage = 30 }) {
  const results = await Promise.allSettled(
    langs.map(async (lang) => {
      const list = await getJson(cardsUrl({ lang, name, setId, page, perPage }));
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
