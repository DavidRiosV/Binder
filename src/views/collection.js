// Colección: todas las cartas que tienes, en tus binders o sueltas (sin binder).
import * as store from '../lib/store.js';
import { langLabel, LANGS } from '../lib/tcgdex.js';
import { slotFace } from './cardFace.js';
import { binderValue, formatEur } from '../lib/value.js';
import { enrich } from '../lib/enrich.js';
import { h, modal, toast, confirmDialog, errorMessage } from '../ui.js';
import { openCardSheet } from './cardSheet.js';
import { latinName } from '../lib/latinName.js';

const SORTS = {
  recent: { label: 'Obtenidas recientemente', fn: (a, b) => (b.acquired_at ?? '').localeCompare(a.acquired_at ?? '') },
  value: { label: 'Más valiosas', fn: (a, b) => (Number(b.price_eur) || 0) - (Number(a.price_eur) || 0) },
  dex: { label: 'Número de Pokédex', fn: (a, b) => (a.dex_ids?.[0] ?? 99999) - (b.dex_ids?.[0] ?? 99999) || String(a.card_number).localeCompare(String(b.card_number), 'es', { numeric: true }) },
  name: { label: 'Nombre', fn: (a, b) => latinName(a.card_name).localeCompare(latinName(b.card_name), 'es') },
  set: { label: 'Expansión y número', fn: (a, b) => (a.set_name ?? '').localeCompare(b.set_name ?? '', 'es') || String(a.card_number).localeCompare(String(b.card_number), 'es', { numeric: true }) },
  year: { label: 'Año', fn: (a, b) => (b.year ?? 0) - (a.year ?? 0) },
};

export async function collectionView(root) {
  const summary = h('div', { class: 'stat-row' });
  const grid = h('div', { class: 'collection-grid' }, h('p', { class: 'muted' }, 'Cargando tu colección…'));
  const text = h('input', { type: 'search', placeholder: 'Buscar en tu colección…' });
  const lang = h('select', {}, h('option', { value: '' }, 'Todos los idiomas'), LANGS.map((l) => h('option', { value: l.code }, l.label)));
  const setSel = h('select', {}, h('option', { value: '' }, 'Todas las expansiones'));
  const rarSel = h('select', {}, h('option', { value: '' }, 'Todas las rarezas'));
  const sort = h('select', {}, Object.entries(SORTS).map(([k, v]) => h('option', { value: k }, v.label)));

  root.append(
    h('div', { class: 'page-head' }, h('h1', {}, 'Mi colección')),
    summary,
    h('div', { class: 'toolbar' }, text, lang, setSel, rarSel, sort),
    grid);

  let cards;
  try {
    cards = await store.listOwned();
  } catch (err) {
    grid.replaceChildren(h('p', { class: 'form-msg' }, errorMessage(err)));
    return;
  }

  const fillOptions = () => {
    const opt = (sel, values, first) => {
      const cur = sel.value;
      sel.replaceChildren(h('option', { value: '' }, first), ...values.map((v) => h('option', { value: v, selected: v === cur }, v)));
    };
    opt(setSel, [...new Set(cards.map((c) => c.set_name).filter(Boolean))].sort(), 'Todas las expansiones');
    opt(rarSel, [...new Set(cards.map((c) => c.rarity).filter(Boolean))].sort(), 'Todas las rarezas');
  };

  const paint = () => {
    const q = text.value.trim().toLowerCase();
    const shown = cards
      .filter((c) => (!q || `${c.card_name} ${latinName(c.card_name)} ${c.set_name ?? ''} ${c.illustrator ?? ''}`.toLowerCase().includes(q))
        && (!lang.value || c.card_lang === lang.value)
        && (!setSel.value || c.set_name === setSel.value)
        && (!rarSel.value || c.rarity === rarSel.value))
      .sort(SORTS[sort.value].fn);
    const v = binderValue(cards);
    const paid = cards.reduce((s, c) => s + (c.price_paid != null ? Number(c.price_paid) : 0), 0);
    summary.replaceChildren(
      stat(String(cards.length), 'cartas'),
      stat(formatEur(v.owned), 'valor en Cardmarket'),
      stat(formatEur(paid), 'lo que pagaste'),
      stat(String(new Set(cards.map((c) => c.set_name).filter(Boolean)).size), 'expansiones'));
    if (!cards.length) {
      grid.replaceChildren(h('div', { class: 'shelf-empty' },
        h('p', {}, 'Tu colección está vacía.'),
        h('p', { class: 'muted' }, 'Añade cartas desde Cartas con «A mi colección», o marca «La tengo» en un binder.')));
      return;
    }
    grid.replaceChildren(...shown.map((c) => {
      return h('button', {
        class: 'coll-card', type: 'button',
        onclick: () => openCardSheet(c, {
          list: shown,
          onChange: (s) => { if (!s.owned) cards = cards.filter((x) => x !== s); paint(); },
          optionsFor: (s) => (store.isLoose(s.binders)
            ? { binderName: 'Sin binder', onRemoveFromCollection: () => removeLoose(s), onPutInBinder: () => putInBinder(s) }
            : { binderName: s.binders?.name }),
        }),
      },
      h('div', { class: 'coll-img' }, slotFace(c)),
      h('span', { class: 'coll-name', title: c.card_name }, latinName(c.card_name)),
      h('span', { class: 'coll-meta' }, [c.set_name, c.year, langLabel(c.card_lang)].filter(Boolean).join(' · ')),
      h('span', { class: 'coll-price' }, formatEur(c.price_eur)));
    }));
    if (!shown.length) grid.replaceChildren(h('p', { class: 'muted' }, 'Ninguna carta coincide con los filtros.'));
  };

  async function removeLoose(c) {
    if (!(await confirmDialog(`Se quitará ${latinName(c.card_name)} de tu colección.`, 'Quitar'))) return;
    try {
      await store.deleteSlot(c.id);
      cards = cards.filter((x) => x !== c);
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function putInBinder(c) {
    let binders;
    try { binders = await store.listBindersBasic(); } catch (err) { toast(errorMessage(err), 'error'); return; }
    if (!binders.length) { toast('Aún no tienes binders. Crea uno en Binders.'); return; }
    modal(`¿En qué binder pongo ${latinName(c.card_name)}?`, (close) => h('div', { class: 'modal-body menu' },
      binders.map((b) => h('button', {
        class: 'menu-item binder-pick', style: { '--cover': b.cover_color },
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            const moved = await store.moveCardToBinder(c, b);
            Object.assign(c, moved, { binders: { id: b.id, name: b.name, settings: b.settings } });
            toast(`${latinName(c.card_name)} puesta en ${b.name}.`);
            close();
            paint();
          } catch (err) { toast(errorMessage(err), 'error'); e.currentTarget.disabled = false; }
        },
      }, h('strong', {}, b.name), h('span', {}, `${b.cols}×${b.rows} · ${b.pages} páginas`)))));
  }

  for (const el of [text, lang, setSel, rarSel, sort]) el.addEventListener('input', paint);
  fillOptions();
  paint();
  let t = null;
  enrich(cards, () => { if (!document.body.contains(grid)) return; clearTimeout(t); t = setTimeout(() => { fillOptions(); paint(); }, 500); });
}

function stat(value, label) {
  return h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label));
}
