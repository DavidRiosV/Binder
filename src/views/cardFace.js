// Cara de una carta: la imagen oficial si existe; si no, una ficha con la ilustración del Pokémon.
import { imageUrl, typeColor } from '../lib/tcgdex.js';
import { h } from '../ui.js';

const ART = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

/**
 * info: { name, image, dexIds, types, setName, number, category }
 * Las cartas sin foto en el catálogo (muchas japonesas, chinas y promos) se dibujan con el color de su tipo,
 * la ilustración oficial del Pokémon y sus datos, para que se reconozcan de un vistazo.
 */
export function cardFace(info, { quality = 'low', lazy = true } = {}) {
  const src = imageUrl(info.image, quality);
  if (!src) return fallback(info);
  const img = h('img', { src, alt: info.name ?? '', loading: lazy ? 'lazy' : 'eager', class: 'card-img' });
  img.addEventListener('error', () => img.replaceWith(fallback(info)), { once: true });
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
    name: slot.card_name, image: slot.card_image, dexIds: slot.dex_ids, types: slot.types,
    setName: slot.set_name, number: slot.card_number, category: slot.category,
  }, opts);
}
