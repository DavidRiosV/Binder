// Lista de deseados: las cartas que quieres conseguir, con su precio, como la colección.
import * as store from '../lib/store.js';
import { langLabel, LANGS } from '../lib/tcgdex.js';
import { slotFace } from './cardFace.js';
import { formatEur } from '../lib/value.js';
import { enrich } from '../lib/enrich.js';
import { h, modal, toast, confirmDialog, errorMessage } from '../ui.js';
import { openCardSheet } from './cardSheet.js';
import { openCardPicker } from './cardPicker.js';
import { cardRow } from './addTo.js';
import { latinName } from '../lib/latinName.js';
import { icon } from './icons.js';

const price = (c) => (c.price_eur == null ? null : Number(c.price_eur));
const SORTS = {
  recent: { label: 'Añadidas recientemente', fn: (a, b) => b.position - a.position },
  priceDesc: { label: 'Más caras primero', fn: (a, b) => (price(b) ?? -1) - (price(a) ?? -1) },
  priceAsc: { label: 'Más baratas primero', fn: (a, b) => (price(a) ?? Infinity) - (price(b) ?? Infinity) },
  name: { label: 'Nombre', fn: (a, b) => latinName(a.card_name).localeCompare(latinName(b.card_name), 'es') },
  set: { label: 'Expansión y número', fn: (a, b) => (a.set_name ?? '').localeCompare(b.set_name ?? '', 'es') || String(a.card_number).localeCompare(String(b.card_number), 'es', { numeric: true }) },
};

export async function wishlistView(root) {
  const summary = h('div', { class: 'stat-row' });
  const grid = h('div', { class: 'collection-grid' }, h('p', { class: 'muted' }, 'Cargando tu lista de deseados…'));
  const text = h('input', { type: 'search', placeholder: 'Buscar en tus deseados…' });
  const lang = h('select', {}, h('option', { value: '' }, 'Todos los idiomas'), LANGS.map((l) => h('option', { value: l.code }, l.label)));
  const setSel = h('select', {}, h('option', { value: '' }, 'Todas las expansiones'));
  const rarSel = h('select', {}, h('option', { value: '' }, 'Todas las rarezas'));
  const sort = h('select', {}, Object.entries(SORTS).map(([k, v]) => h('option', { value: k }, v.label)));

  root.append(
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Lista de deseados'), h('p', { class: 'muted page-sub' }, 'Las cartas que buscas, con lo que cuestan ahora en Cardmarket.')),
      h('button', { class: 'btn btn-primary btn-with-ico', onclick: addCards }, icon('plus'), 'Añadir cartas')),
    summary,
    h('div', { class: 'toolbar' }, text, lang, setSel, rarSel, sort),
    grid);

  let cards = [];
  try {
    cards = await store.listWishlist();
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

  function paint() {
    const q = text.value.trim().toLowerCase();
    const shown = cards
      .filter((c) => (!q || `${c.card_name} ${latinName(c.card_name)} ${c.set_name ?? ''} ${c.illustrator ?? ''}`.toLowerCase().includes(q))
        && (!lang.value || c.card_lang === lang.value)
        && (!setSel.value || c.set_name === setSel.value)
        && (!rarSel.value || c.rarity === rarSel.value))
      .sort(SORTS[sort.value].fn);
    const priced = cards.filter((c) => price(c) != null);
    const total = priced.reduce((s, c) => s + price(c), 0);
    const top = priced.reduce((m, c) => (!m || price(c) > price(m) ? c : m), null);
    summary.replaceChildren(
      stat(String(cards.length), cards.length === 1 ? 'carta deseada' : 'cartas deseadas'),
      stat(formatEur(total), 'total en Cardmarket'),
      stat(top ? formatEur(price(top)) : '—', top ? `la más cara: ${latinName(top.card_name)}` : 'la más cara'),
      stat(String(cards.length - priced.length), 'sin precio'));
    if (!cards.length) {
      grid.replaceChildren(h('div', { class: 'shelf-empty' },
        h('p', {}, 'Tu lista de deseados está vacía.'),
        h('p', { class: 'muted' }, 'Añade cartas aquí o desde Cartas con «A deseados». Cuando consigas una, pulsa «¡La conseguí!» y pasa a tu colección.'),
        h('button', { class: 'btn btn-primary', onclick: addCards }, 'Añadir cartas')));
      return;
    }
    if (!shown.length) { grid.replaceChildren(h('p', { class: 'muted' }, 'Ninguna carta coincide con los filtros.')); return; }
    grid.replaceChildren(...shown.map((c) => h('button', {
      class: 'coll-card wish-card', type: 'button',
      onclick: () => openCardSheet(c, {
        list: shown,
        onChange: () => paint(),
        optionsFor: (s) => ({ binderName: 'Lista de deseados', onObtain: () => obtain(s), onRemoveFromWishlist: () => remove(s) }),
      }),
    },
    h('div', { class: 'coll-img' }, slotFace(c)),
    h('span', { class: 'coll-name', title: c.card_name }, latinName(c.card_name)),
    h('span', { class: 'coll-meta' }, [c.set_name, c.year, langLabel(c.card_lang)].filter(Boolean).join(' · ')),
    h('span', { class: 'coll-price' }, price(c) == null ? 'Sin precio' : formatEur(price(c))))));
  }

  async function obtain(c) {
    try {
      await store.obtainWish(c);
      cards = cards.filter((x) => x !== c);
      toast(`¡${latinName(c.card_name)} ya está en tu colección!`);
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function remove(c) {
    if (!(await confirmDialog(`Se quitará ${latinName(c.card_name)} de tu lista de deseados.`, 'Quitar'))) return;
    try {
      await store.deleteSlot(c.id);
      cards = cards.filter((x) => x !== c);
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  function addCards() {
    openCardPicker({
      title: 'Añadir a deseados',
      ownedOption: false,
      commitLabel: (n) => (n ? `Añadir ${n} a deseados` : 'Añadir a deseados'),
      onAdd: async (picked) => {
        await store.addCardsToWishlist(picked.map((c) => cardRow(c, false)));
        toast(picked.length === 1 ? 'Añadida a tu lista de deseados.' : `${picked.length} cartas añadidas a tu lista de deseados.`);
        cards = await store.listWishlist();
        fillOptions();
        paint();
        startEnrich();
      },
    });
  }

  let t = null;
  let cancel = null;
  function startEnrich() {
    cancel?.();
    cancel = enrich(cards, () => { if (!document.body.contains(grid)) return; clearTimeout(t); t = setTimeout(() => { fillOptions(); paint(); }, 500); });
  }

  for (const el of [text, lang, setSel, rarSel, sort]) el.addEventListener('input', paint);
  fillOptions();
  paint();
  startEnrich();
}

function stat(value, label) {
  return h('div', { class: 'stat' }, h('strong', {}, value), h('span', {}, label));
}
