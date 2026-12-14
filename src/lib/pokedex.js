// Pokédex: lista de especies de PokeAPI y búsqueda de un Pokémon por nombre o número.

export const GENERATIONS = [
  { n: 1, from: 1, to: 151, label: 'Kanto' },
  { n: 2, from: 152, to: 251, label: 'Johto' },
  { n: 3, from: 252, to: 386, label: 'Hoenn' },
  { n: 4, from: 387, to: 493, label: 'Sinnoh' },
  { n: 5, from: 494, to: 649, label: 'Teselia' },
  { n: 6, from: 650, to: 721, label: 'Kalos' },
  { n: 7, from: 722, to: 809, label: 'Alola' },
  { n: 8, from: 810, to: 905, label: 'Galar' },
  { n: 9, from: 906, to: 1025, label: 'Paldea' },
];

export function generationOf(id) {
  return GENERATIONS.find((g) => id >= g.from && id <= g.to)?.n ?? null;
}

export function normalize(text) {
  return String(text ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

// Sufijos que llevan las cartas y no forman parte del nombre del Pokémon
const SUFFIXES = /\s+(ex|gx|v|vmax|vstar|v-union|lv\.?\s*x|prime|break|legend|δ|star|☆)$/i;

/** Devuelve { id, name } si el texto es un Pokémon (nombre en inglés/español o número), o null. */
export function findPokemon(query, species) {
  const raw = String(query ?? '').trim();
  if (!raw) return null;
  const num = raw.match(/^#?(\d{1,4})$/);
  if (num) return species.find((s) => s.id === Number(num[1])) ?? null;
  let q = raw;
  while (SUFFIXES.test(q)) q = q.replace(SUFFIXES, '');
  const key = normalize(q);
  if (!key) return null;
  return species.find((s) => normalize(s.name) === key)
    ?? species.find((s) => (s.alt ?? []).some((a) => normalize(a) === key))
    ?? null;
}

const CACHE_KEY = 'binder:species:v1';

/** Lista de 1025 especies con nombre (inglés). Se guarda en el navegador para no repetir la descarga. */
export async function loadSpecies() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (cached?.length) return cached;
  } catch { /* caché corrupta: se vuelve a descargar */ }
  const res = await fetch('https://pokeapi.co/api/v2/pokemon-species?limit=1025');
  if (!res.ok) throw new Error(`PokeAPI ${res.status}`);
  const { results } = await res.json();
  const species = results.map((r) => ({ id: Number(r.url.match(/\/(\d+)\/?$/)[1]), name: r.name }));
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(species)); } catch { /* sin espacio: da igual */ }
  return species;
}

export function displayName(name) {
  return name.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export function spriteUrl(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}
