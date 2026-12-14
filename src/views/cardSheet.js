// Ficha de una carta: imagen, datos, precio y los datos de tu copia.
import * as store from '../lib/store.js';
import { langLabel, typeLabel, rarityLabel } from '../lib/tcgdex.js';
import { slotFace } from './cardFace.js';
import { formatEur } from '../lib/value.js';
import { h, modal, toast, errorMessage } from '../ui.js';

const CONDITIONS = ['Mint', 'Near Mint', 'Excellent', 'Good', 'Light Played', 'Played', 'Poor', 'Gradeada'];

export function cardmarketUrl(name) {
  return `https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(name)}`;
}

/** Abre la ficha. actions: { onChange(slot), onMove(), onRemove() } (todas opcionales). */
export function openCardSheet(slot, { onChange, onMove, onRemove, binderName } = {}) {
  return modal(slot.card_name, (close) => {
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
    const fact = (label, value) => (value == null || value === '' ? null : h('div', { class: 'fact' }, h('span', {}, label), h('strong', {}, String(value))));
    const types = slot.types?.length ? slot.types.map(typeLabel).join(', ') : null;
    const ownedBtn = h('button', {
      class: `btn ${slot.owned ? '' : 'btn-primary'}`,
      onclick: async () => {
        const patch = { owned: !slot.owned };
        if (!slot.owned && !slot.acquired_at) patch.acquired_at = new Date().toISOString().slice(0, 10);
        if (await save(patch)) { toast(slot.owned ? 'Añadida a tu colección.' : 'Quitada de tu colección.'); close(); }
      },
    }, slot.owned ? 'Ya no la tengo' : 'La tengo');

    const face = h('div', { class: 'sheet-card' }, slotFace(slot, { quality: 'high', lazy: false }));
    // Brillo que sigue al ratón, como al inclinar una carta de verdad
    face.addEventListener('pointermove', (e) => {
      const r = face.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
      face.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
      face.style.setProperty('--ry', `${(x - 0.5) * 12}deg`);
      face.style.setProperty('--gx', `${x * 100}%`);
      face.style.setProperty('--gy', `${y * 100}%`);
    });
    face.addEventListener('pointerleave', () => { for (const k of ['--rx', '--ry']) face.style.setProperty(k, '0deg'); });

    return h('div', { class: 'modal-body sheet-body' },
      h('div', { class: 'sheet-left' },
        face,
        h('div', { class: 'price-box' },
          h('span', { class: 'muted' }, slot.price_eur == null ? 'Sin precio en Cardmarket' : 'Tendencia en Cardmarket'),
          slot.price_eur == null ? null : h('span', { class: 'price-big' }, formatEur(slot.price_eur)),
          h('a', { href: cardmarketUrl(slot.card_name), target: '_blank', rel: 'noopener' }, 'Buscarla en Cardmarket'))),
      h('div', { class: 'sheet-right' },
        h('div', { class: 'sheet-tags' },
          h('span', { class: `status-pill ${slot.owned ? 'is-owned' : ''}` }, slot.owned ? 'La tienes' : 'Te falta'),
          h('span', { class: 'tag' }, langLabel(slot.card_lang)),
          slot.year ? h('span', { class: 'tag' }, String(slot.year)) : null),
        h('p', { class: 'sheet-set' }, [slot.set_name, slot.card_number ? `#${slot.card_number}` : null].filter(Boolean).join(' · ') || 'Expansión desconocida'),
        h('div', { class: 'facts' },
          fact('Rareza', rarityLabel(slot.rarity)),
          fact('Tipo', types ?? slot.category),
          fact('Artista', slot.illustrator),
          fact('Binder', binderName)),
        slot.owned ? h('form', {
          class: 'form copy-form',
          onsubmit: async (e) => {
            e.preventDefault();
            if (await save({ acquired_at: acquired.value || null, condition: condition.value || null, price_paid: paid.value === '' ? null : Number(paid.value), notes: notes.value.trim() || null })) toast('Guardado.');
          },
        },
        h('h3', {}, 'Tu copia'),
        h('div', { class: 'two-col' }, h('label', {}, 'Fecha de obtención', acquired), h('label', {}, 'Estado', condition)),
        h('div', { class: 'two-col' }, h('label', {}, 'Lo que pagaste (€)', paid), h('label', {}, 'Notas', notes)),
        h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit' }, 'Guardar'))) : null,
        h('div', { class: 'sheet-actions' },
          ownedBtn,
          onMove ? h('button', { class: 'btn', onclick: () => { close(); onMove(); } }, 'Mover de hueco') : null,
          onRemove ? h('button', { class: 'btn btn-danger', onclick: () => { close(); onRemove(); } }, 'Quitar del binder') : null)));
  }, { cls: 'modal-card' });
}
