// Fondo de la web: un muro de cartas inclinado que se desliza despacio, tapado con el color del tema.
import { listSetsNewest, getSet, imageUrl } from '../lib/tcgdex.js';
import { listOwned } from '../lib/store.js';
import { loadTheme, onThemeChange } from '../lib/theme.js';
import { h } from '../ui.js';

const RANDOM_KEY = 'binder:bg:random';
const TILES = 60;

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Cartas al azar de expansiones recientes, guardadas un día en el navegador. */
async function randomImages() {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const c = JSON.parse(localStorage.getItem(RANDOM_KEY) ?? 'null');
    if (c?.day === today && c.images?.length) return c.images;
  } catch { /* nada */ }
  const sets = (await listSetsNewest('en')).slice(0, 30);
  const picks = shuffle(sets.slice()).slice(0, 3);
  const full = await Promise.all(picks.map((s) => getSet('en', s.id).catch(() => null)));
  const images = shuffle(full.flatMap((s) => (s?.cards ?? []).filter((c) => c.image).map((c) => c.image))).slice(0, TILES);
  try { localStorage.setItem(RANDOM_KEY, JSON.stringify({ day: today, images })); } catch { /* nada */ }
  return images;
}

async function collectionImages() {
  const own = shuffle((await listOwned()).map((c) => c.card_image).filter(Boolean));
  if (own.length >= 12) return own.slice(0, TILES);
  return own.concat(await randomImages()).slice(0, TILES);
}

export function mountBackdrop() {
  const track = h('div', { class: 'backdrop-track' });
  const el = h('div', { class: 'backdrop', 'aria-hidden': 'true' }, track, h('div', { class: 'backdrop-veil' }));
  document.body.prepend(el);
  let token = 0;

  async function fill(mode) {
    const my = ++token;
    el.dataset.mode = mode;
    if (mode === 'plain') { track.replaceChildren(); return; }
    let images = [];
    try { images = mode === 'collection' ? await collectionImages() : await randomImages(); } catch { images = []; }
    if (my !== token || !images.length) return;
    // Se repite la lista para que el muro llene la pantalla y el bucle no tenga saltos
    const list = images.length < TILES ? Array.from({ length: TILES }, (_, i) => images[i % images.length]) : images;
    const col = (offset) => h('div', { class: 'backdrop-col', style: { '--d': `${offset}` } },
      [...list, ...list].filter((_, i) => i % 6 === offset).map((src) => h('img', { src: imageUrl(src, 'low'), alt: '', loading: 'lazy', decoding: 'async' })));
    track.replaceChildren(...[0, 1, 2, 3, 4, 5].map(col));
    requestAnimationFrame(() => el.classList.add('ready'));
  }

  fill(loadTheme().background);
  onThemeChange((t, patch) => { if ('background' in patch) { el.classList.remove('ready'); fill(t.background); } });
  return { refresh: () => fill(loadTheme().background) };
}
