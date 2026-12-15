// Portada de un binder: un color, una imagen tuya o una carta en la ventana de la tapa.
import * as photos from '../lib/photos.js';
import { imageUrl, altImageUrls } from '../lib/tcgdex.js';
import { h, toast, errorMessage } from '../ui.js';
import { openCardPicker } from './cardPicker.js';
import { latinName } from '../lib/latinName.js';

export const COVERS = [
  '#e4572e', '#c8463c', '#e8833a', '#f2b630', '#c9b037', '#8bc34a', '#3d9970', '#1f7a5c',
  '#2bb3a3', '#2e86ab', '#3b5bdb', '#1d2a44', '#5b3cc4', '#8e5bd6', '#d65b9a', '#b23a6f',
  '#7a4b2a', '#a0522d', '#6b7280', '#2b2b2b', '#f4efe6', '#0f4c5c',
];

/** Pinta la portada en un elemento (estantería o primera hoja del álbum). */
export function applyCover(el, binder) {
  el.style.setProperty('--cover', binder.cover_color || COVERS[0]);
  const cover = binder.settings?.cover;
  el.classList.remove('cover-has-img', 'cover-has-card');
  el.querySelector(':scope > .cover-card-img')?.remove();
  if (!cover) return;
  if (cover.kind === 'image' && cover.path) {
    el.classList.add('cover-has-img');
    photos.url(cover.path).then((u) => el.style.setProperty('--cover-img', `url("${u}")`)).catch(() => el.classList.remove('cover-has-img'));
  } else if (cover.kind === 'card' && cover.src) {
    el.classList.add('cover-has-card');
    el.prepend(h('img', { class: 'cover-card-img', src: cover.src, alt: cover.name ?? '', loading: 'lazy' }));
  }
}

/**
 * Selector de portada para los formularios. Devuelve { el, value() };
 * value() sube la imagen si hace falta y da { cover_color, cover } (cover va en binder.settings.cover).
 */
export function coverPicker({ color = COVERS[0], cover = null } = {}) {
  let mode = cover?.kind ?? 'color';
  let file = null;
  let card = cover?.kind === 'card' ? cover : null;
  let imagePath = cover?.kind === 'image' ? cover.path : null;

  const preview = h('div', { class: 'cover cover-preview' }, h('span', { class: 'cover-title' }, 'Portada'));
  const repaint = () => {
    const fake = { cover_color: color, settings: {} };
    if (mode === 'card' && card) fake.settings.cover = card;
    if (mode === 'image' && imagePath && !file) fake.settings.cover = { kind: 'image', path: imagePath };
    applyCover(preview, fake);
    if (mode === 'image' && file) {
      preview.classList.add('cover-has-img');
      preview.style.setProperty('--cover-img', `url("${URL.createObjectURL(file)}")`);
    }
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    imageBox.hidden = mode !== 'image';
    cardBox.hidden = mode !== 'card';
    cardLabel.textContent = card ? latinName(card.name) : 'Ninguna carta elegida';
  };

  const swatches = h('div', { class: 'chips swatches' },
    COVERS.map((c) => h('button', {
      type: 'button', class: 'swatch', style: { background: c }, 'aria-label': `Color ${c}`, 'aria-pressed': String(c === color),
      onclick: (e) => { color = c; custom.value = c; mark(e.currentTarget); repaint(); },
    })));
  const custom = h('input', { type: 'color', class: 'swatch-custom', value: color, title: 'Otro color', 'aria-label': 'Otro color' });
  custom.addEventListener('input', () => { color = custom.value; mark(null); repaint(); });
  swatches.append(custom);
  function mark(btn) { for (const b of swatches.querySelectorAll('.swatch')) b.setAttribute('aria-pressed', String(b === btn)); }

  const tabs = h('div', { class: 'chips' }, [['color', 'Solo color'], ['image', 'Imagen'], ['card', 'Una carta']].map(([m, label]) => h('button', {
    type: 'button', class: 'chip', dataset: { mode: m }, onclick: () => { mode = m; repaint(); },
  }, label)));

  const fileInput = h('input', { type: 'file', accept: 'image/*' });
  fileInput.addEventListener('change', () => { file = fileInput.files?.[0] ?? null; repaint(); });
  const imageBox = h('label', { class: 'cover-opt' }, 'Imagen de portada', fileInput, h('small', { class: 'muted' }, 'Se recorta para llenar la tapa. El color se usa para el lomo.'));

  const cardLabel = h('span', { class: 'muted' });
  const cardBox = h('div', { class: 'cover-opt' },
    h('div', { class: 'cover-card-row' }, cardLabel,
      h('button', {
        type: 'button', class: 'btn btn-sm',
        onclick: () => openCardPicker({
          title: 'Carta para la portada', single: true,
          onAdd: async ([c]) => {
            const src = imageUrl(c.image, 'high') ?? altImageUrls(c.lang, c.id)[0];
            if (!src) throw new Error('Esa carta no tiene imagen. Elige otra.');
            card = { kind: 'card', src, name: c.name, id: c.id, lang: c.lang };
            repaint();
          },
        }),
      }, 'Elegir carta')));

  const el = h('div', { class: 'cover-picker' },
    preview,
    h('div', { class: 'cover-controls' }, tabs, imageBox, cardBox, h('span', { class: 'field-label' }, 'Color'), swatches));
  repaint();

  return {
    el,
    async value() {
      if (mode === 'image') {
        if (file) {
          try { imagePath = await photos.upload(await photos.resize(file)); file = null; }
          catch (err) { toast(errorMessage(err), 'error'); throw err; }
        }
        return { cover_color: color, cover: imagePath ? { kind: 'image', path: imagePath } : null };
      }
      if (mode === 'card') return { cover_color: color, cover: card };
      return { cover_color: color, cover: null };
    },
  };
}
