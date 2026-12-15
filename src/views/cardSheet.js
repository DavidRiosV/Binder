// Ficha de una carta: imagen, datos, precio y los datos de tu copia.
import * as store from '../lib/store.js';
import { langLabel, typeLabel, rarityLabel, typeColor } from '../lib/tcgdex.js';
import { slotFace } from './cardFace.js';
import { formatEur } from '../lib/value.js';
import { h, modal, toast, errorMessage } from '../ui.js';
import { latinName } from '../lib/latinName.js';

const CONDITIONS = ['Mint', 'Near Mint', 'Excellent', 'Good', 'Light Played', 'Played', 'Poor', 'Gradeada'];
// Abreviaturas de Cardmarket para los botones de estado
const COND_SHORT = { Mint: 'MT', 'Near Mint': 'NM', Excellent: 'EX', Good: 'GD', 'Light Played': 'LP', Played: 'PL', Poor: 'PO', Gradeada: 'PSA' };

/** Símbolo de rareza, como el que lleva la carta en la esquina. */
function rarityMark(r) {
  const n = String(r ?? '').toLowerCase();
  if (!n || n === 'none') return null;
  if (/hyper|secret|gold|ur\b|crown/.test(n)) return { mark: '★', tier: 'gold' };
  if (/illustration|special|sar|\bsr\b|\bar\b/.test(n)) return { mark: '★', tier: 'holo' };
  if (/ultra|double|\brr|ex\b|\bv\b|vmax|vstar/.test(n)) return { mark: '★★', tier: 'rare' };
  if (/uncommon/.test(n)) return { mark: '◆', tier: 'plain' };
  if (/common/.test(n)) return { mark: '●', tier: 'plain' };
  return { mark: '★', tier: 'rare' };
}

export function cardmarketUrl(name) {
  return `https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=${encodeURIComponent(name)}`;
}

/** Abre la ficha. actions: { onChange(slot), onMove(), onRemove() } (todas opcionales). */
export function openCardSheet(slot, { onChange, onMove, onRemove, binderName, inColor, onToggleColor } = {}) {
  const shownName = latinName(slot.card_name);
  return modal(shownName, (close) => {
    const acquired = h('input', { type: 'date', value: slot.acquired_at ?? '' });
    // Estado: fila de botones tipo Cardmarket (MT, NM, EX…); se guarda el nombre completo
    const condition = { value: slot.condition ?? '' };
    const condRow = h('div', { class: 'cond-row', role: 'radiogroup', 'aria-label': 'Estado' }, CONDITIONS.map((c) => {
      const b = h('button', {
        type: 'button', class: 'cond', role: 'radio', title: c, 'aria-checked': String(slot.condition === c),
        onclick: () => {
          condition.value = condition.value === c ? '' : c;
          for (const x of condRow.children) x.setAttribute('aria-checked', String(x.title === condition.value));
        },
      }, COND_SHORT[c]);
      return b;
    }));
    const paid = h('input', { type: 'number', min: 0, step: '0.01', value: slot.price_paid ?? '', placeholder: '0,00' });
    const notes = h('input', { maxLength: 200, value: slot.notes ?? '', placeholder: 'Firmada, PSA 10, cambio con…' });
    const save = async (patch) => {
      try {
        Object.assign(slot, await store.updateSlot(slot.id, patch));
        onChange?.(slot);
        return true;
      } catch (err) { toast(errorMessage(err), 'error'); return false; }
    };
    const fact = (label, value, icon, cls = '') => (value == null || value === ''
      ? null
      : h('div', { class: `fact ${cls}` }, icon ? h('span', { class: 'fact-icon', 'aria-hidden': 'true' }, icon) : null,
        h('div', { class: 'fact-text' }, h('span', {}, label), h('strong', {}, String(value)))));
    const types = slot.types?.length ? slot.types.map(typeLabel).join(', ') : null;
    const color = typeColor(slot.types?.[0]);
    const rm = rarityMark(slot.rarity);
    const energy = slot.types?.length
      ? h('span', { class: 'energies' }, slot.types.map((t) => h('i', { class: 'energy', style: { '--e': typeColor(t) } })))
      : null;
    // Ganancia o pérdida si sabemos lo que pagaste
    const gain = slot.owned && slot.price_eur != null && slot.price_paid != null ? slot.price_eur - slot.price_paid : null;
    const ownedBtn = h('button', {
      class: `btn ${slot.owned ? 'btn-ghost' : 'btn-primary'}`,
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

    const setLine = h('div', { class: 'sheet-setline' },
      h('span', { class: 'sheet-set' }, slot.set_name || 'Expansión desconocida'),
      slot.card_number ? h('span', { class: 'sheet-num' }, `#${slot.card_number}`) : null);

    return h('div', { class: 'modal-body sheet-body', style: { '--type': color } },
      h('div', { class: 'sheet-left' },
        h('div', { class: 'sheet-stage' }, face),
        h('div', { class: 'price-box' },
          h('div', { class: 'price-head' },
            h('span', { class: 'price-label' }, slot.price_eur == null ? 'Sin precio en Cardmarket' : 'Tendencia Cardmarket'),
            gain == null ? null : h('span', { class: `gain ${gain >= 0 ? 'up' : 'down'}`, title: 'Precio actual menos lo que pagaste' },
              `${gain >= 0 ? '▲ +' : '▼ '}${formatEur(gain)}`)),
          slot.price_eur == null ? null : h('span', { class: 'price-big' }, formatEur(slot.price_eur)),
          h('a', { class: 'price-link', href: cardmarketUrl(shownName), target: '_blank', rel: 'noopener' }, 'Ver en Cardmarket ↗'))),
      h('div', { class: 'sheet-right' },
        h('div', { class: 'sheet-tags' },
          h('span', { class: `status-pill ${slot.owned ? 'is-owned' : ''}` }, slot.owned ? '✓ La tienes' : 'Te falta'),
          h('span', { class: 'tag' }, langLabel(slot.card_lang)),
          slot.year ? h('span', { class: 'tag' }, String(slot.year)) : null,
          shownName !== slot.card_name ? h('span', { class: 'tag tag-orig', lang: slot.card_lang }, slot.card_name) : null),
        setLine,
        h('div', { class: 'facts' },
          fact('Rareza', rarityLabel(slot.rarity), rm ? h('span', { class: `rarity-mark ${rm.tier}` }, rm.mark) : null),
          fact('Tipo', types ?? slot.category, energy),
          fact('Ilustración', slot.illustrator, '✎'),
          fact('Binder', binderName, '❏')),
        slot.owned ? h('form', {
          class: 'form copy-form',
          onsubmit: async (e) => {
            e.preventDefault();
            if (await save({ acquired_at: acquired.value || null, condition: condition.value || null, price_paid: paid.value === '' ? null : Number(paid.value), notes: notes.value.trim() || null })) toast('Guardado.');
          },
        },
        h('div', { class: 'copy-head' }, h('h3', {}, 'Tu copia'), h('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, 'Guardar')),
        h('div', { class: 'copy-field' }, h('span', { class: 'copy-label' }, 'Estado'), condRow),
        h('div', { class: 'two-col' }, h('label', {}, 'Fecha de obtención', acquired), h('label', {}, 'Lo que pagaste (€)', paid)),
        h('label', {}, 'Notas', notes)) : null,
        h('div', { class: 'sheet-actions' },
          ownedBtn,
          onToggleColor && !slot.owned ? h('button', { class: 'btn', onclick: () => { close(); onToggleColor(); } }, inColor ? 'Verla en gris' : 'Verla en color') : null,
          onMove ? h('button', { class: 'btn', onclick: () => { close(); onMove(); } }, 'Mover de hueco') : null,
          onRemove ? h('button', { class: 'btn btn-danger', onclick: () => { close(); onRemove(); } }, 'Quitar del binder') : null)));
  }, { cls: 'modal-card' });
}
