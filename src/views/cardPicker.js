// Ventana grande para añadir cartas: filtros a la izquierda, idioma y buscador arriba,
// cuadrícula de cartas con precio y una bandeja con las seleccionadas.
import {
  LANGS, searchCards, translateCardName, imageUrl, filterOptions, listSetsNewest, cardCached, cardPrice, typeColor, rarityLabel, TYPE_LIST, typeFilterValue,
} from '../lib/tcgdex.js';
import { typeIcon } from './typeIcons.js';
import { cardFace } from './cardFace.js';
import { loadSpecies, findPokemon, displayName } from '../lib/pokedex.js';
import { ownedIndex, wishIndex, addCardsToCollection, addCardsToWishlist } from '../lib/store.js';
import { addManyToBinder, cardRow } from './addTo.js';
import { toast } from '../ui.js';
import { formatEur } from '../lib/value.js';
import { h, errorMessage } from '../ui.js';
import { latinName, localPokemonName } from '../lib/latinName.js';

const PER_PAGE = 30;
const LANG_KEY = 'binder:picker-lang';
// Última búsqueda y filtros: se recuperan al volver a abrir el buscador
const STATE_KEY = 'binder:picker-state';
let speciesPromise = null;
const species = () => (speciesPromise ??= loadSpecies().catch(() => { speciesPromise = null; return []; }));

const SORTS = [
  { value: '', label: 'Relevancia' },
  { value: 'name:ASC', label: 'Nombre (A-Z)' },
  { value: 'name:DESC', label: 'Nombre (Z-A)' },
  { value: 'localId:ASC', label: 'Número de carta' },
  { value: 'price:DESC', label: 'Precio: más caras primero' },
  { value: 'price:ASC', label: 'Precio: más baratas primero' },
];

/**
 * Abre la ventana de añadir cartas.
 * - single: true → al pulsar «Añadir» se añade esa carta y se cierra (para un hueco concreto).
 * - onAdd(cards, { owned, currentPage }) → hace el trabajo; si lanza un error, la ventana sigue abierta.
 * - currentPageOption: muestra el interruptor «Añadir a la página actual».
 */
/**
 * Todas las búsquedas de cartas usan esta misma ventana (Cartas, Pokédex, Deseados, añadir a un binder…).
 * Si no se indica otra cosa, el pie siempre trae las mismas acciones: Seleccionadas, ♡ A deseados,
 * A mi colección y Poner en un binder. `onDone()` se llama después de cualquiera de ellas.
 */
export function openCardPicker({
  title = 'Añadir cartas', single = false,
  onAdd = (cards, { owned }) => addManyToBinder(cards, owned),
  onAddCollection = defaultAddCollection, onAddWishlist = defaultAddWishlist, onDone = null,
  ownedOption = true, currentPageOption = false, initial = {}, container = null,
  commitLabel = (n) => (n ? `Poner ${n} en un binder` : 'Poner en un binder'),
}) {
  let lang = initial.lang ?? localStorage.getItem(LANG_KEY) ?? 'es';
  if (!LANGS.some((l) => l.code === lang)) lang = 'es';
  let section = 'cards';
  let results = [];
  let page = 1;
  let hasMore = false;
  let loading = false;
  let runId = 0;
  let owned = { cards: new Set(), dex: new Set() };
  let sets = [];
  let defaultSetApplied = false;
  let autoSet = null; // expansión puesta por defecto (no elegida por ti)
  let typeIdx = -1; // tipo elegido (posición en TYPE_LIST)
  let langTypes = [];
  const typeValue = () => (typeIdx < 0 ? '' : typeFilterValue(typeIdx, langTypes));
  const selected = new Map(); // "lang/id" → carta
  const details = new Map(); // "lang/id" → { price, rarity }
  ownedIndex().then((o) => { owned = o; paintGrid(); }).catch(() => {});
  let wished = new Set();
  wishIndex().then((w) => { wished = w; if (w.size) paintGrid(); }).catch(() => {});

  // En una ventana (dialog) o dentro de una página (container)
  const dlg = h(container ? 'div' : 'dialog', { class: `picker${container ? ' picker-inline' : ''}`, 'aria-label': title });
  const close = () => {
    if (container) { selected.clear(); paintGrid(); return; }
    dlg.close(); dlg.remove(); moreIo.disconnect(); io.disconnect();
  };
  if (!container) dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });

  // --- Controles ---
  const input = h('input', { type: 'search', value: initial.name ?? '', placeholder: 'Busca un Pokémon, una carta o un artista' });
  const sortSel = h('select', {}, SORTS.map((s) => h('option', { value: s.value }, s.label)));
  const rarSel = h('select', {}, h('option', { value: '' }, 'Todas las rarezas'));
  const catSel = h('select', {}, h('option', { value: '' }, 'Todas las categorías'));
  const setSel = h('select', {}, h('option', { value: '' }, 'Todas las expansiones'));
  const artist = h('input', { type: 'search', placeholder: 'Todos los artistas' });
  const typeBox = h('div', { class: 'type-grid' });
  const typeNow = h('span', { class: 'type-current' });
  const status = h('p', { class: 'muted picker-status' });
  let droppedNote = '';
  const grid = h('div', { class: 'picker-grid' });
  const sentinel = h('div', { class: 'picker-sentinel' });
  const setGrid = h('div', { class: 'set-grid', hidden: true });
  const ownedSwitch = h('input', { type: 'checkbox', role: 'switch', checked: initial.owned ?? true });
  const pageSwitch = h('input', { type: 'checkbox', role: 'switch', checked: false });
  const tray = h('div', { class: 'tray', hidden: true });
  const trayBtn = h('button', { class: 'btn tray-btn', type: 'button', onclick: () => { tray.hidden = !tray.hidden; paintTray(); } });
  const addBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => commit([...selected.values()]) });
  // Añadir a «Mi colección» sin ponerlas en ningún binder
  const wishBtn = onAddWishlist ? h('button', { class: 'btn', type: 'button', title: 'Cartas que quieres conseguir', onclick: () => commit([...selected.values()], onAddWishlist) }, '♡ A deseados') : null;
  const collBtn = onAddCollection ? h('button', { class: 'btn', type: 'button', title: 'Se guardan como tuyas sin ocupar huecos de ningún binder', onclick: () => commit([...selected.values()], onAddCollection) }, 'A mi colección') : null;

  const langTabs = h('div', { class: 'lang-tabs', role: 'tablist' }, LANGS.map((l) => h('button', {
    type: 'button', role: 'tab', class: 'lang-tab', 'aria-selected': String(l.code === lang), dataset: { code: l.code },
    onclick: () => {
      if (lang === l.code) return;
      dlg.classList.remove('show-filters');
      lang = l.code;
      localStorage.setItem(LANG_KEY, lang);
      for (const b of langTabs.children) b.setAttribute('aria-selected', String(b.dataset.code === lang));
      setSel.value = '';
      defaultSetApplied = false;
      loadOptions().then(() => (section === 'sets' ? paintSets() : run(1)));
    },
  }, l.label)));

  const navBtn = (key, label) => h('button', {
    type: 'button', class: 'picker-nav-item', 'aria-current': String(section === key), dataset: { key },
    onclick: () => showSection(key),
  }, label);
  const nav = h('nav', { class: 'picker-nav' }, navBtn('cards', 'Cartas sueltas'), navBtn('sets', 'Expansiones'));

  const side = h('aside', { class: 'picker-side' },
    nav,
    h('div', { class: 'picker-filters' },
      h('div', { class: 'picker-filters-head' }, h('h3', {}, 'Filtros'), h('button', { class: 'link-btn', type: 'button', onclick: reset }, 'Restablecer')),
      h('label', {}, 'Ordenar por', sortSel),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Tipo'), typeBox, typeNow),
      h('label', {}, 'Categoría', catSel),
      h('label', {}, 'Rareza', rarSel),
      h('label', {}, 'Artista', artist),
      h('label', {}, 'Expansión', setSel)));

  const filtersToggle = h('button', { class: 'btn picker-filters-toggle', type: 'button', onclick: () => dlg.classList.toggle('show-filters') }, 'Filtros');

  const footer = h('footer', { class: 'picker-foot' },
    h('div', { class: 'picker-switches' },
      ownedOption ? h('label', { class: 'switch' }, h('span', {}, h('strong', {}, 'Las tengo')), ownedSwitch) : null,
      currentPageOption && !single ? h('label', { class: 'switch' }, h('span', {}, h('strong', {}, 'Añadir a la página actual')), pageSwitch) : null),
    single ? h('span', { class: 'muted' }, 'Pulsa Añadir en la carta que quieras poner en el hueco.')
      : h('div', { class: 'picker-commit' }, trayBtn, wishBtn, collBtn, addBtn),
    tray);

  dlg.append(
    h('div', { class: 'picker-body' },
      side,
      h('main', { class: 'picker-main' },
        h('div', { class: 'picker-top' }, langTabs,
          h('form', { class: 'picker-search', onsubmit: (e) => { e.preventDefault(); run(1); } }, input, filtersToggle),
          container ? null : h('button', { class: 'icon-btn picker-close', type: 'button', 'aria-label': 'Cerrar', onclick: close }, '✕')),
        h('div', { class: 'picker-scroll' }, status, grid, setGrid, sentinel))),
    footer);

  // --- Datos de filtros ---
  async function loadOptions() {
    const [opts, list] = await Promise.all([filterOptions(lang), listSetsNewest(lang).catch(() => [])]);
    sets = list;
    const fill = (sel, values, first) => {
      sel.replaceChildren(h('option', { value: '' }, first), ...values.map((v) => h('option', { value: v }, v)));
    };
    fill(rarSel, opts.rarities ?? [], 'Todas las rarezas');
    fill(catSel, opts.categories ?? [], 'Todas las categorías');
    setSel.replaceChildren(h('option', { value: '' }, 'Todas las expansiones'),
      ...sets.map((s) => h('option', { value: s.id }, `${s.name} (${s.id})`)));
    langTypes = opts.types ?? [];
    paintTypes();
  }

  function paintTypes() {
    typeBox.dataset.active = String(typeIdx >= 0);
    typeNow.textContent = typeIdx >= 0 ? TYPE_LIST[typeIdx].label : 'Todos los tipos';
    typeBox.replaceChildren(...TYPE_LIST.map((t, i) => h('button', {
      type: 'button', class: 'type-btn', title: t.label, 'aria-label': t.label, 'aria-pressed': String(i === typeIdx),
      dataset: { key: t.key }, style: { '--type': t.color },
      onclick: () => { typeIdx = typeIdx === i ? -1 : i; paintTypes(); run(1); },
    }, typeIcon(t.key))));
  }

  function reset() {
    input.value = ''; sortSel.value = ''; rarSel.value = ''; catSel.value = ''; artist.value = ''; typeIdx = -1;
    paintTypes();
    setSel.value = sets[0]?.id ?? '';
    autoSet = setSel.value || null;
    run(1);
  }

  function showSection(key) {
    section = key;
    for (const b of nav.children) b.setAttribute('aria-current', String(b.dataset.key === key));
    grid.hidden = key !== 'cards';
    setGrid.hidden = key !== 'sets';
    sentinel.hidden = key !== 'cards';
    if (key === 'sets') { status.textContent = `${sets.length} expansiones en ${LANGS.find((l) => l.code === lang).label.toLowerCase()}`; paintSets(); } else run(1);
  }

  function paintSets() {
    setGrid.replaceChildren(...sets.map((s) => h('button', {
      type: 'button', class: 'set-tile',
      onclick: () => { setSel.value = s.id; input.value = ''; showSection('cards'); },
    },
    s.logo ? h('img', { src: `${s.logo}.webp`, alt: '', loading: 'lazy' }) : h('span', { class: 'set-tile-noimg' }, s.id),
    h('strong', {}, s.name),
    h('span', { class: 'muted' }, `${s.cardCount?.official ?? s.cardCount?.total ?? '?'} cartas · ${s.id}`))));
  }

  // --- Recordar la última búsqueda ---
  function restoreState() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null'); } catch { saved = null; }
    if (!saved) return;
    const pick = (sel, v) => { if (v && [...sel.options].some((o) => o.value === v)) sel.value = v; };
    if (!initial.name) input.value = saved.q ?? '';
    pick(sortSel, saved.sort);
    pick(rarSel, saved.rarity);
    pick(catSel, saved.category);
    artist.value = saved.artist ?? '';
    typeIdx = Number.isInteger(saved.typeIdx) ? saved.typeIdx : -1;
    paintTypes();
    if (!saved.auto) {
      pick(setSel, saved.set);
      if (!saved.set || setSel.value === saved.set) defaultSetApplied = true;
    }
  }

  function saveState() {
    localStorage.setItem(STATE_KEY, JSON.stringify({
      q: input.value.trim(), sort: sortSel.value, rarity: rarSel.value, category: catSel.value,
      set: setSel.value, auto: Boolean(setSel.value && setSel.value === autoSet), artist: artist.value.trim(), typeIdx,
    }));
  }

  // --- Búsqueda ---
  async function run(p, retried = false) {
    if (section !== 'cards') return;
    if (!retried && p === 1) droppedNote = '';
    const id = ++runId;
    const q = input.value.trim();
    if (!defaultSetApplied) {
      defaultSetApplied = true;
      if (!q && !setSel.value && sets[0]) { setSel.value = sets[0].id; autoSet = sets[0].id; }
    }
    // Al escribir un nombre se busca en todas las expansiones, salvo que hayas elegido una tú
    if (q && autoSet && setSel.value === autoSet) { setSel.value = ''; autoSet = null; }
    if (p === 1) saveState();
    page = p;
    loading = true;
    status.textContent = p === 1 ? 'Buscando…' : status.textContent;
    if (p === 1) { results = []; grid.replaceChildren(); }
    try {
      const mon = q ? findPokemon(q, await species()) : null;
      const [field, order] = sortSel.value.split(':');
      const apiSort = field && field !== 'price' ? { field, order } : undefined;
      // En japonés, coreano y chino se busca por el nombre local del Pokémon (muchas cartas no traen su número de Pokédex)
      const local = mon ? await localPokemonName(mon.id, lang) : null;
      const filters = {
        dexId: local ? undefined : mon?.id, setId: setSel.value || undefined, rarity: rarSel.value || undefined,
        category: catSel.value || undefined, type: typeValue() || undefined, illustrator: artist.value.trim() || undefined,
      };
      // Si no es un Pokémon, se busca por nombre de carta; si así no sale nada, por artista.
      let found = await searchCards({ langs: [lang], name: local ?? (mon ? undefined : q || undefined), page, perPage: PER_PAGE, filters, sort: apiSort });
      let more = found.length === PER_PAGE;
      // Coreano: TCGdex apenas tiene cartas coreanas, pero cada set coreano copia al japonés (mismo código y número).
      // Se añaden las japonesas como impresiones coreanas, con su nombre coreano y la foto oficial coreana.
      if (lang === 'ko' && (mon || !q) && !filters.setId && !filters.rarity && !filters.category) {
        const jaName = mon ? await localPokemonName(mon.id, 'ja') : null;
        const jaTypes = filters.type ? (await filterOptions('ja')).types ?? [] : [];
        const ja = await searchCards({
          langs: ['ja'], name: jaName ?? undefined, page, perPage: PER_PAGE, sort: apiSort,
          filters: { dexId: jaName ? undefined : mon?.id, type: filters.type ? typeFilterValue(typeIdx, jaTypes) : undefined, illustrator: filters.illustrator },
        }).catch(() => []);
        const have = new Set(found.map((c) => c.id.toLowerCase()));
        found = found.concat(ja.filter((c) => !have.has(c.id.toLowerCase())).map((c) => ({
          ...c, lang: 'ko', mirror: 'ja', image: undefined,
          name: jaName && local ? c.name.replace(jaName, local) : c.name,
        })));
        more = more || ja.length === PER_PAGE;
      }
      // Nombre escrito en otro idioma (p. ej. «Agudeza de Lem» en la pestaña de inglés): se traduce con la misma carta
      let translated = null;
      if (!found.length && q && !mon && p === 1) {
        translated = await translateCardName(q, lang).catch(() => null);
        if (translated) {
          found = await searchCards({ langs: [lang], name: translated, page, perPage: PER_PAGE, filters, sort: apiSort });
          more = found.length === PER_PAGE;
        }
      }
      // Sin resultados por culpa de filtros que se quedaron puestos de otra búsqueda: se quitan y se repite
      const active = [
        rarSel.value && `rareza «${rarSel.value}»`, catSel.value && `categoría «${catSel.value}»`,
        typeIdx >= 0 && 'tipo', artist.value.trim() && `artista «${artist.value.trim()}»`,
        setSel.value && setSel.value !== autoSet && 'expansión',
      ].filter(Boolean);
      if (!found.length && q && p === 1 && active.length && !retried) {
        rarSel.value = ''; catSel.value = ''; artist.value = ''; typeIdx = -1; paintTypes();
        if (setSel.value !== autoSet) setSel.value = '';
        droppedNote = `No había nada con los filtros que tenías puestos (${active.join(', ')}), así que los he quitado.`;
        return run(1, true);
      }
      let byArtist = false;
      if (!found.length && q && !mon && !filters.illustrator && p === 1) {
        found = await searchCards({ langs: [lang], page, perPage: PER_PAGE, filters: { ...filters, illustrator: q }, sort: apiSort });
        byArtist = found.length > 0;
        more = found.length === PER_PAGE;
      }
      if (id !== runId) return;
      results = results.concat(found);
      hasMore = more;
      const setName = sets.find((s) => s.id === setSel.value)?.name;
      status.textContent = results.length
        ? [
          `${results.length}${hasMore ? '+' : ''} cartas`,
          mon ? `de ${displayName(mon.name)} (#${mon.id})` : byArtist ? `ilustradas por «${q}»` : translated ? `de «${translated}»` : q ? `con «${q}»` : null,
          setName ? `en ${setName}` : null,
        ].filter(Boolean).join(' ') + (droppedNote ? `. ${droppedNote}` : '')
        : `No hay cartas${q ? ` de «${q}»` : ''} con estos filtros en ${LANGS.find((l) => l.code === lang).label.toLowerCase()}. Prueba otro idioma o quita filtros.`;
      paintGrid(found, p === 1);
    } catch (err) {
      if (id === runId) status.textContent = errorMessage(err);
    } finally {
      if (id === runId) loading = false;
    }
  }

  const keyOf = (c) => `${c.lang}/${c.id}`;

  function sortedByPrice(list) {
    const [field, order] = sortSel.value.split(':');
    if (field !== 'price') return list;
    const dir = order === 'ASC' ? 1 : -1;
    return list.slice().sort((a, b) => {
      const pa = details.get(keyOf(a))?.price; const pb = details.get(keyOf(b))?.price;
      if (pa == null && pb == null) return 0;
      if (pa == null) return 1;
      if (pb == null) return -1;
      return (pa - pb) * dir;
    });
  }

  function paintGrid(added = null, fresh = true) {
    if (section !== 'cards') return;
    const list = added && !fresh ? added : sortedByPrice(results);
    const tiles = list.map(tile);
    if (added && !fresh) grid.append(...tiles); else grid.replaceChildren(...tiles);
    paintFooter();
  }

  function tile(c) {
    const key = keyOf(c);
    const d = details.get(key);
    const price = h('span', { class: 'tile-price' }, d ? formatEur(d.price) : '');
    const meta = h('span', { class: 'tile-meta' }, `#${c.localId}${d?.official ? `/${d.official}` : ''}`, d?.rarity ? h('span', { class: 'tile-rarity' }, d.rarity) : null);
    const isSel = selected.has(key);
    const btn = h('button', {
      type: 'button', class: `btn ${isSel ? 'btn-selected' : 'btn-add'}`,
      onclick: () => {
        if (single) { commit([c]); return; }
        if (selected.has(key)) selected.delete(key); else selected.set(key, c);
        el.replaceWith(tile(c));
        paintFooter();
      },
    }, single ? '+ Añadir' : isSel ? '✓ Seleccionada' : '+ Añadir');
    const el = h('article', { class: `tile${isSel ? ' is-selected' : ''}`, dataset: { key } },
      h('div', { class: 'tile-img' },
        cardFace({ lang: c.lang, id: c.id, name: c.name, image: c.image, dexIds: d?.dexIds, types: d?.types, setName: d?.setName, number: c.localId, category: d?.category }),
        owned.cards.has(key) ? h('span', { class: 'have-tag' }, 'La tienes')
          : wished.has(key) ? h('span', { class: 'have-tag wish-tag' }, '♡ En deseados') : null),
      h('div', { class: 'tile-row' }, h('strong', { class: 'tile-name', title: c.name }, latinName(c.name)), price),
      meta, btn);
    if (!d) watch(el, c);
    return el;
  }

  // Precio y rareza: se piden solo para las cartas que se ven, de pocas en pocas.
  const queue = [];
  let active = 0;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      queue.push(e.target);
    }
    pump();
  }, { rootMargin: '300px' });
  const pending = new WeakMap();
  function watch(el, c) { pending.set(el, c); io.observe(el); }
  function pump() {
    while (active < 6 && queue.length) {
      const el = queue.shift();
      const c = pending.get(el);
      if (!c) continue;
      active++;
      cardCached(c.lang, c.id).then((full) => {
        const set = sets.find((s) => s.id === full.set?.id);
        details.set(keyOf(c), {
          price: cardPrice(full), rarity: rarityLabel(full.rarity),
          dexIds: full.dexId ?? null, types: full.types ?? null, setName: full.set?.name ?? null, category: full.category ?? null,
          official: full.set?.cardCount?.official ?? set?.cardCount?.official ?? null,
        });
        if (el.isConnected) el.replaceWith(tile(c));
      }).catch(() => {}).finally(() => { active--; pump(); });
    }
  }

  const moreIo = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && hasMore && !loading && section === 'cards') run(page + 1);
  }, { rootMargin: '400px' });
  moreIo.observe(sentinel);

  function paintFooter() {
    const n = selected.size;
    trayBtn.textContent = `Seleccionadas (${n})`;
    trayBtn.disabled = n === 0;
    addBtn.textContent = commitLabel ? commitLabel(n) : n === 1 ? 'Añadir 1 carta' : `Añadir ${n} cartas`;
    addBtn.disabled = n === 0;
    if (wishBtn) wishBtn.disabled = n === 0;
    if (collBtn) { collBtn.disabled = n === 0; collBtn.textContent = n ? `${n === 1 ? 'Solo' : 'Solo las ' + n} a mi colección` : 'A mi colección'; }
    if (!n) tray.hidden = true;
    if (!tray.hidden) paintTray();
  }

  function paintTray() {
    tray.replaceChildren(...[...selected.values()].map((c) => h('div', { class: 'tray-item' },
      c.image ? h('img', { src: imageUrl(c.image, 'low'), alt: '' }) : h('div', { class: 'noimg' }, latinName(c.name)),
      h('span', {}, latinName(c.name)),
      h('button', {
        class: 'icon-btn', type: 'button', 'aria-label': `Quitar ${latinName(c.name)}`,
        onclick: () => { selected.delete(keyOf(c)); paintGrid(); },
      }, '✕'))));
  }

  async function commit(cards, handler = onAdd) {
    if (!cards.length) return;
    addBtn.disabled = true;
    if (collBtn) collBtn.disabled = true;
    if (wishBtn) wishBtn.disabled = true;
    try {
      await handler(cards, { owned: ownedSwitch.checked, currentPage: pageSwitch.checked });
      close();
      await onDone?.();
    } catch (err) {
      status.textContent = errorMessage(err);
      paintFooter();
    }
  }

  // Búsqueda mientras escribes (con una pequeña espera) y al cambiar filtros.
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => run(1), 400); });
  artist.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => run(1), 500); });
  for (const sel of [sortSel, rarSel, catSel]) sel.addEventListener('change', () => run(1));
  setSel.addEventListener('change', () => { autoSet = null; run(1); });

  if (container) container.append(dlg); else { document.body.append(dlg); dlg.showModal(); }
  input.focus();
  paintFooter();
  loadOptions().then(() => { restoreState(); run(1); }).catch((err) => { status.textContent = errorMessage(err); });
}

async function defaultAddCollection(cards) {
  await addCardsToCollection(cards.map((c) => cardRow(c, true)));
  toast(cards.length === 1 ? `${latinName(cards[0].name)} añadida a tu colección.` : `${cards.length} cartas añadidas a tu colección.`);
}

async function defaultAddWishlist(cards) {
  await addCardsToWishlist(cards.map((c) => cardRow(c, false)));
  toast(cards.length === 1 ? `${latinName(cards[0].name)} añadida a tu lista de deseados.` : `${cards.length} cartas añadidas a tu lista de deseados.`);
}
