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

/**
 * Abre la ficha. opts: { onChange(slot), onMove(), onRemove(), binderName, inColor, onToggleColor,
 *   onRemoveFromCollection(), onPutInBinder(), onObtain(), onRemoveFromWishlist(), onAddWishlist() } (todas opcionales).
 * Con opts.list (las cartas de la lista que estás viendo) se puede pasar a la anterior o la siguiente
 * con las flechas, el teclado o deslizando; opts.optionsFor(slot) da las acciones de cada una.
 */
export function openCardSheet(slot, opts = {}) {
  const list = opts.list?.length ? opts.list : null;
  let index = list ? Math.max(0, list.indexOf(slot)) : 0;
  const optsFor = (s) => (opts.optionsFor ? { ...opts, ...opts.optionsFor(s) } : opts);
  return modal(latinName(slot.card_name), (close) => {
    const stage = h('div', { class: 'sheet-stage-wrap' });
    const counter = h('span', { class: 'sheet-counter' });
    const go = (d) => {
      if (!list) return;
      const to = index + d;
      if (to < 0 || to >= list.length) return;
      index = to;
      show(list[index], d);
    };
    const prev = h('button', { class: 'sheet-nav prev', type: 'button', 'aria-label': 'Carta anterior', onclick: () => go(-1) }, '‹');
    const next = h('button', { class: 'sheet-nav next', type: 'button', 'aria-label': 'Carta siguiente', onclick: () => go(1) }, '›');
    const show = (s, dir = 0) => {
      const body = sheetBody(s, optsFor(s), close);
      if (dir) body.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
      stage.replaceChildren(body);
      const title = stage.closest('dialog')?.querySelector('.modal-head h2');
      if (title) title.textContent = latinName(s.card_name);
      if (list) {
        counter.textContent = `${index + 1} de ${list.length}`;
        prev.disabled = index === 0;
        next.disabled = index === list.length - 1;
      }
    };
    show(list ? list[index] : slot);
    if (!list) return stage;
    // Teclado (← →) fuera de los campos de texto, y deslizar con el dedo
    setTimeout(() => {
      stage.closest('dialog')?.addEventListener('keydown', (e) => {
        if (e.target.closest('input, select, textarea')) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      });
    });
    let sx = null; let sy = null;
    stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx; const dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    });
    return h('div', { class: 'sheet-carousel' }, prev, stage, next, counter);
  }, { cls: 'modal-card' });
}

function sheetBody(slot, { onChange, onMove, onRemove, binderName, inColor, onToggleColor, onRemoveFromCollection, onPutInBinder, onObtain, onRemoveFromWishlist, onAddWishlist } = {}, close) {
  const shownName = latinName(slot.card_name);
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
        onObtain ? h('span', { class: 'status-pill is-wish' }, '♡ La quieres')
          : h('span', { class: `status-pill ${slot.owned ? 'is-owned' : ''}` }, slot.owned ? '✓ La tienes' : 'Te falta'),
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
      onObtain ? h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn btn-primary', onclick: () => { close(); onObtain(); } }, '¡La conseguí!'),
        onRemoveFromWishlist ? h('button', { class: 'btn btn-ghost', onclick: () => { close(); onRemoveFromWishlist(); } }, 'Quitar de deseados') : null) :
      h('div', { class: 'sheet-actions' },
        onAddWishlist && !slot.owned ? h('button', { class: 'btn', onclick: () => { close(); onAddWishlist(); } }, '♡ A deseados') : null,
        onPutInBinder ? h('button', { class: 'btn', onclick: () => { close(); onPutInBinder(); } }, 'Poner en un binder') : null,
        onRemoveFromCollection ? h('button', { class: 'btn btn-ghost', onclick: () => { close(); onRemoveFromCollection(); } }, 'Quitar de mi colección') : ownedBtn,
        onToggleColor && !slot.owned ? h('button', { class: 'btn', onclick: () => { close(); onToggleColor(); } }, inColor ? 'Verla en gris' : 'Verla en color') : null,
        onMove ? h('button', { class: 'btn', onclick: () => { close(); onMove(); } }, 'Mover de hueco') : null,
        onRemove ? h('button', { class: 'btn btn-danger', onclick: () => { close(); onRemove(); } }, 'Quitar del binder') : null)));
}
