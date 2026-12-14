// Elegir un binder y poner en él una carta encontrada en el buscador o la Pokédex.
import * as store from '../lib/store.js';
import { imageUrl } from '../lib/tcgdex.js';
import { h, modal, toast, errorMessage } from '../ui.js';

export function cardRow(card, owned = true) {
  return {
    kind: 'card', owned,
    acquired_at: owned ? new Date().toISOString().slice(0, 10) : null,
    card_id: card.id, card_lang: card.lang, card_name: card.name, card_number: String(card.localId), card_image: card.image ?? null,
  };
}

export async function addToBinder(card) {
  let binders;
  try { binders = await store.listBindersBasic(); } catch (err) { toast(errorMessage(err), 'error'); return false; }
  return modal(`Añadir ${card.name}`, (close) => {
    let owned = true;
    const src = imageUrl(card.image, 'low');
    const ownedToggle = h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: true, onchange: (e) => { owned = e.target.checked; } }), 'Ya la tengo (se añade a mi colección)');
    return h('div', { class: 'modal-body add-to' },
      src ? h('img', { class: 'add-to-img', src, alt: '' }) : null,
      h('div', { class: 'form' },
        ownedToggle,
        binders.length
          ? h('div', { class: 'menu' }, binders.map((b) => h('button', {
            class: 'menu-item binder-pick', style: { '--cover': b.cover_color },
            onclick: async (e) => {
              e.currentTarget.disabled = true;
              try {
                await store.addCardToBinder(b, cardRow(card, owned));
                toast(`${card.name} añadida a ${b.name}.`);
                close(true);
              } catch (err) { toast(errorMessage(err), 'error'); e.currentTarget.disabled = false; }
            },
          }, h('strong', {}, b.name), h('span', {}, `${b.cols}×${b.rows} · ${b.pages} páginas`))))
          : h('p', { class: 'muted' }, 'Aún no tienes binders. Crea uno en Mis binders.')));
  });
}

/** Elegir binder para varias cartas a la vez (desde Buscar o la Pokédex). Lanza error si algo falla. */
export async function addManyToBinder(cards, owned = true) {
  const binders = await store.listBindersBasic();
  if (!binders.length) throw new Error('Aún no tienes binders. Crea uno en Binders y vuelve aquí.');
  const n = cards.length;
  const done = await modal(n === 1 ? `¿Dónde pongo ${cards[0].name}?` : `¿Dónde pongo estas ${n} cartas?`, (close) => h('div', { class: 'modal-body menu' },
    binders.map((b) => h('button', {
      class: 'menu-item binder-pick', style: { '--cover': b.cover_color },
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        try {
          await store.addCardsToBinder(b, cards.map((c) => cardRow(c, owned)));
          toast(n === 1 ? `${cards[0].name} añadida a ${b.name}.` : `${n} cartas añadidas a ${b.name}.`);
          close(true);
        } catch (err) { toast(errorMessage(err), 'error'); e.currentTarget.disabled = false; }
      },
    }, h('strong', {}, b.name), h('span', {}, `${b.cols}×${b.rows} · ${b.pages} páginas`)))));
  if (!done) throw new Error('No se ha añadido ninguna carta.');
}
