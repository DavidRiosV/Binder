// Ficha de una carta: imagen, datos, precio y los datos de tu copia.
import * as store from '../lib/store.js';
import { imageUrl, langLabel } from '../lib/tcgdex.js';
import { formatEur } from '../lib/value.js';
import { h, modal, toast, errorMessage } from '../ui.js';

const CONDITIONS = ['Mint', 'Near Mint', 'Excellent', 'Good', 'Light Played', 'Played', 'Poor', 'Gradeada'];

export function cardmarketUrl(name) {
  return `https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(name)}`;
}

/** Abre la ficha. actions: { onChange(slot), onMove(), onRemove() } (todas opcionales). */
export function openCardSheet(slot, { onChange, onMove, onRemove, binderName } = {}) {
  return modal(slot.card_name, (close) => {
    const src = imageUrl(slot.card_image, 'high');
    const acquired = h('input', { type: 'date', value: slot.acquired_at ?? '' });
    const condition = h('select', {}, h('option', { value: '' }, '—'), CONDITIONS.map((c) => h('option', { value: c, selected: slot.condition === c }, c)));
    const paid = h('input', { type: 'number', min: 0, step: '0.01', value: slot.price_paid ?? '', placeholder: '0,00' });
    const notes = h('input', { maxLength: 200, value: slot.notes ?? '', placeholder: 'Firmada, PSA 10, cambio con…' });
    const save = async (patch) => {
      try {
        Object.assign(slot, await store.updateSlot(slot.id, patch));
        onChange?.(slot);
        return true;
      } catch (err) { toast(errorMessage(err), 'error'); return false; }
    };
    const row = (label, value) => (value == null || value === '' ? null : [h('dt', {}, label), h('dd', {}, value)]);
    const ownedBtn = h('button', {
      class: `btn ${slot.owned ? '' : 'btn-primary'}`,
      onclick: async () => {
        const patch = { owned: !slot.owned };
        if (!slot.owned && !slot.acquired_at) patch.acquired_at = new Date().toISOString().slice(0, 10);
        if (await save(patch)) { toast(slot.owned ? 'Añadida a tu colección.' : 'Quitada de tu colección.'); close(); }
      },
    }, slot.owned ? 'Ya no la tengo' : 'La tengo');

    return h('div', { class: 'modal-body detail' },
      h('div', { class: 'detail-img' },
        src ? h('img', { src, alt: slot.card_name })
          : h('div', { class: 'noimg big' }, h('strong', {}, slot.card_name), h('span', {}, 'Sin imagen en el catálogo'))),
      h('div', { class: 'detail-info' },
        h('div', { class: 'price-box' },
          h('span', { class: 'price-big' }, formatEur(slot.price_eur)),
          h('span', { class: 'muted' }, slot.price_eur == null ? 'Sin precio en Cardmarket' : 'Tendencia en Cardmarket'),
          h('a', { href: cardmarketUrl(slot.card_name), target: '_blank', rel: 'noopener' }, 'Ver en Cardmarket')),
        h('dl', {},
          row('Expansión', slot.set_name),
          row('Año', slot.year),
          row('Número', slot.card_number),
          row('Idioma', langLabel(slot.card_lang)),
          row('Rareza', slot.rarity),
          row('Tipo', slot.types?.join(', ') || slot.category),
          row('Artista', slot.illustrator),
          row('Binder', binderName),
          row('Estado', slot.owned ? 'La tienes' : 'Te falta')),
        slot.owned ? h('form', {
          class: 'form copy-form',
          onsubmit: async (e) => {
            e.preventDefault();
            if (await save({ acquired_at: acquired.value || null, condition: condition.value || null, price_paid: paid.value === '' ? null : Number(paid.value), notes: notes.value.trim() || null })) toast('Guardado.');
          },
        },
        h('h3', {}, 'Tu copia'),
        h('div', { class: 'two-col' }, h('label', {}, 'Fecha de obtención', acquired), h('label', {}, 'Estado', condition)),
        h('label', {}, 'Lo que pagaste (€)', paid),
        h('label', {}, 'Notas', notes),
        h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit' }, 'Guardar'))) : null,
        h('div', { class: 'actions stack' },
          ownedBtn,
          onMove ? h('button', { class: 'btn', onclick: () => { close(); onMove(); } }, 'Mover a otro hueco') : null,
          onRemove ? h('button', { class: 'btn btn-danger', onclick: () => { close(); onRemove(); } }, 'Quitar del binder') : null)));
  }, { wide: true });
}
