// Cara de una carta: la imagen oficial si existe; si no, una ficha con la ilustración del Pokémon.
import { imageUrl, typeColor, altImageUrls } from '../lib/tcgdex.js';
import { h } from '../ui.js';
import { latinName } from '../lib/latinName.js';

const ART = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

/**
 * info: { name, image, dexIds, types, setName, number, category }
 * Las cartas sin foto en el catálogo (muchas japonesas, chinas y promos) se dibujan con el color de su tipo,
 * la ilustración oficial del Pokémon y sus datos, para que se reconozcan de un vistazo.
 */
// Recuerda qué imagen funcionó (o que ninguna) para no repetir peticiones al volver a pintar
const resolved = new Map();

export function cardFace(info, { quality = 'low', lazy = true } = {}) {
  // Primero la imagen de TCGdex; si no hay o falla, las de respaldo; si tampoco, la ficha dibujada.
  const own = imageUrl(info.image, quality);
  const alts = altImageUrls(info.lang, info.id);
  const key = `${info.lang}/${info.id}/${quality}`;
  const known = info.id ? resolved.get(key) : undefined;
  if (known === null) return fallback(info);
  const queue = known ? [known] : [own, ...alts].filter(Boolean);
  if (!queue.length) return fallback(info);
  const jpPrint = info.lang === 'zh-tw' || info.lang === 'ko';
  const img = h('img', { alt: info.name ?? '', loading: lazy ? 'lazy' : 'eager', class: 'card-img' });
  const next = () => {
    const src = queue.shift();
    if (!src) { if (info.id) resolved.set(key, null); img.replaceWith(fallback(info)); return; }
    img.src = src;
    img.dataset.source = src === own ? 'tcgdex' : src.includes('pokemoncard.co.kr') ? 'pokemoncard.co.kr' : 'limitless';
    if (src !== own && jpPrint && src.includes('limitless')) img.title = 'Imagen de la impresión japonesa (misma ilustración)';
  };
  img.addEventListener('error', next);
  img.addEventListener('load', () => { if (info.id) resolved.set(key, img.src); });
  next();
  return img;
}

export function fallback({ name, dexIds, types, setName, number, category }) {
  const dex = Array.isArray(dexIds) ? dexIds[0] : dexIds;
  const color = typeColor(types?.[0]);
  const art = dex
    ? h('img', { class: 'cf-art', src: `${ART}/${dex}.png`, alt: '', loading: 'lazy' })
    : h('span', { class: 'cf-initial', 'aria-hidden': 'true' }, [...(name ?? '?')][0]);
  if (dex) art.addEventListener('error', () => art.replaceWith(h('span', { class: 'cf-initial', 'aria-hidden': 'true' }, [...(name ?? '?')][0])), { once: true });
  return h('div', { class: 'card-fallback', style: { '--type': color }, role: 'img', 'aria-label': `${name ?? 'Carta'} (sin foto en el catálogo)` },
    h('div', { class: 'cf-top' }, h('span', { class: 'cf-name' }, name ?? ''), category && !dex ? h('span', { class: 'cf-cat' }, category) : null),
    h('div', { class: 'cf-window' }, art),
    h('div', { class: 'cf-bottom' },
      h('span', {}, [setName, number ? `#${number}` : null].filter(Boolean).join(' · ')),
      h('span', { class: 'cf-note' }, 'Sin foto oficial')));
}

/** Atajo para una celda guardada en la base de datos. */
export function slotFace(slot, opts) {
  return cardFace({
    lang: slot.card_lang, id: slot.card_id,
    name: latinName(slot.card_name), image: slot.card_image, dexIds: slot.dex_ids, types: slot.types,
    setName: slot.set_name, number: slot.card_number, category: slot.category,
  }, opts);
}
