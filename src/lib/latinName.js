// Nombre de una carta en alfabeto latino: «ミミッキュVMAX» → «Mimikyu VMAX».
// Los nombres de cada especie (japonés, coreano y chino → español) salen de los CSV de PokeAPI
// y se cargan aparte, la primera vez que hacen falta.
let NAMES = null;
let MAX = 0;
let loading = null;

export function loadNames() {
  loading ??= import('./pokemonNames.json').then((m) => {
    NAMES = m.default;
    MAX = Math.max(...Object.keys(NAMES).map((k) => k.length));
  }).catch(() => { NAMES = {}; });
  return loading;
}

// Prefijos frecuentes en los nombres asiáticos
const PREFIX = [
  ['ロケット団の', "Team Rocket's"], ['ロケットだんの', "Team Rocket's"],
  ['ヒスイ', 'Hisuian'], ['アローラ', 'Alolan'], ['ガラル', 'Galarian'], ['パルデア', 'Paldean'],
  ['かがやく', 'Radiant'], ['ひかる', 'Shining'], ['ダーク', 'Dark'], ['ライト', 'Light'], ['メガ', 'Mega'],
  ['れんげき', 'Rapid Strike'], ['いちげき', 'Single Strike'],
  ['로켓단의', "Team Rocket's"], ['빛나는', 'Radiant'], ['히스이', 'Hisuian'], ['알로라', 'Alolan'], ['가라르', 'Galarian'], ['팔데아', 'Paldean'],
  ['火箭隊的', "Team Rocket's"], ['火箭队的', "Team Rocket's"], ['光輝', 'Radiant'], ['光辉', 'Radiant'],
  ['洗翠', 'Hisuian'], ['阿羅拉', 'Alolan'], ['阿罗拉', 'Alolan'], ['伽勒爾', 'Galarian'], ['伽勒尔', 'Galarian'], ['帕底亞', 'Paldean'], ['帕底亚', 'Paldean'],
];
const ASIAN = /[぀-ヿ㐀-鿿가-힯ｦ-ﾟ]/;

const cache = new Map();

/** Devuelve el nombre en latino, o el original si no se puede traducir entero (entrenadores, objetos…). */
export function latinName(name) {
  if (!name || !ASIAN.test(name) || !NAMES) return name;
  if (cache.has(name)) return cache.get(name);
  const s = name.normalize('NFKC');
  const words = [];
  let text = '';
  const flush = () => { if (text.trim()) words.push(text.trim()); text = ''; };
  let i = 0;
  outer: while (i < s.length) {
    for (const [p, en] of PREFIX) {
      if (s.startsWith(p, i)) { flush(); words.push(en); i += p.length; continue outer; }
    }
    for (let len = Math.min(MAX, s.length - i); len > 0; len--) {
      const latin = NAMES[s.slice(i, i + len)];
      if (latin) { flush(); words.push(latin); i += len; continue outer; }
    }
    const ch = s[i];
    if (ASIAN.test(ch)) { cache.set(name, name); return name; }
    if (ch === '&' || ch === '＆') { flush(); words.push('&'); }
    else if (ch === ' ' || ch === '・') flush();
    else text += ch;
    i++;
  }
  flush();
  const out = words.join(' ').replace(/\s+/g, ' ').trim();
  cache.set(name, out || name);
  return out || name;
}

// Nombre de cada especie en japonés, coreano y chino (por número de Pokédex).
// En TCGdex muchas cartas asiáticas no tienen número de Pokédex (p. ej. Delphox de Ninja Spinner),
// así que en esos idiomas se busca por el nombre local, que sí tienen todas.
const ASIAN_LANGS = ['ja', 'ko', 'zh-tw', 'zh-cn'];
let LOCAL = null;
export async function localPokemonName(dexId, lang) {
  if (!dexId || !ASIAN_LANGS.includes(lang)) return null;
  LOCAL ??= await import('./pokemonLocal.json').then((m) => m.default).catch(() => ({}));
  return LOCAL[dexId]?.[lang] ?? null;
}
