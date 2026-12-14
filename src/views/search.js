// Buscador de cartas: por nombre (de Pokémon en cualquier idioma) y con filtros.
import { LANGS, searchCards, imageUrl, langLabel, filterOptions, listSets } from '../lib/tcgdex.js';
import { loadSpecies, findPokemon, displayName } from '../lib/pokedex.js';
import { ownedIndex } from '../lib/store.js';
import { h, errorMessage } from '../ui.js';

const PER_PAGE = 30;
let lastLangs = ['es', 'en'];
let speciesPromise = null;

function species() {
  speciesPromise ??= loadSpecies().catch(() => { speciesPromise = null; return []; });
  return speciesPromise;
}

/**
 * Panel de búsqueda. onPick(card) se llama al tocar una carta; si devuelve false, la carta queda marcada
 * como añadida y el panel sigue abierto. Devuelve { el, focus }.
 */
export function searchPanel({ onPick, initial = {} }) {
  const langs = new Set(initial.langs ?? lastLangs);
  let page = 1;
  let results = [];
  let owned = { cards: new Set(), dex: new Set() };
  ownedIndex().then((o) => { owned = o; paint(); }).catch(() => {});

  const input = h('input', { type: 'search', value: initial.name ?? '', placeholder: 'Pokémon o carta: Mimikyu, Charizard ex, Profesor…' });
  const list = h('div', { class: 'results' });
  const status = h('p', { class: 'muted search-status' }, 'Escribe un nombre o usa los filtros y pulsa Buscar.');
  const more = h('button', { class: 'btn', hidden: true, onclick: () => run(page + 1) }, 'Cargar más');

  // Filtros
  const setSel = h('select', {}, h('option', { value: '' }, 'Todas'));
  const rarSel = h('select', {}, h('option', { value: '' }, 'Todas'));
  const typeSel = h('select', {}, h('option', { value: '' }, 'Todos'));
  const catSel = h('select', {}, h('option', { value: '' }, 'Todas'));
  const artist = h('input', { placeholder: 'Ej. Mitsuhiro Arita' });
  let options = {};

  async function loadOptions() {
    const codes = [...langs];
    const all = await Promise.all(codes.map((c) => filterOptions(c)));
    options = Object.fromEntries(codes.map((c, i) => [c, all[i]]));
    const union = (k) => [...new Set(all.flatMap((o) => o[k] ?? []))].sort((a, b) => a.localeCompare(b, 'es'));
    const fill = (sel, values, first) => {
      const cur = sel.value;
      sel.replaceChildren(h('option', { value: '' }, first), ...values.map((v) => h('option', { value: v, selected: v === cur }, v)));
    };
    fill(rarSel, union('rarities'), 'Todas');
    fill(typeSel, union('types'), 'Todos');
    fill(catSel, union('categories'), 'Todas');
    try {
      const sets = (await listSets(codes[0])).slice().reverse();
      const cur = setSel.value;
      setSel.replaceChildren(h('option', { value: '' }, 'Todas'), ...sets.map((s) => h('option', { value: s.id, selected: s.id === cur }, `${s.name} (${s.id})`)));
    } catch { /* sin expansiones */ }
  }
  loadOptions();

  const langChips = h('div', { class: 'chips' }, LANGS.map((l) => h('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(langs.has(l.code)),
    onclick: (e) => {
      if (langs.has(l.code)) { if (langs.size > 1) langs.delete(l.code); } else langs.add(l.code);
      e.currentTarget.setAttribute('aria-pressed', String(langs.has(l.code)));
      lastLangs = [...langs];
      loadOptions();
    },
  }, l.label)));

  /** Los filtros de rareza, tipo y categoría se escriben distinto en cada idioma: solo se aplican donde existen. */
  function filtersFor(lang, dexId) {
    const o = options[lang] ?? {};
    const f = { dexId, setId: setSel.value || undefined, illustrator: artist.value.trim() || undefined };
    for (const [sel, key, list] of [[rarSel, 'rarity', 'rarities'], [typeSel, 'type', 'types'], [catSel, 'category', 'categories']]) {
      if (!sel.value) continue;
      if (!(o[list] ?? []).includes(sel.value)) return null;
      f[key] = sel.value;
    }
    return f;
  }

  const hasFilters = () => [setSel, rarSel, typeSel, catSel].some((s) => s.value) || artist.value.trim();

  function paint() {
    const groups = LANGS.map((l) => l.code).filter((code) => results.some((c) => c.lang === code));
    list.replaceChildren(...groups.map((code) => h('section', { class: 'lang-group' },
      h('h3', {}, `${langLabel(code)} `, h('span', { class: 'muted' }, `(${results.filter((c) => c.lang === code).length})`)),
      h('div', { class: 'result-grid' }, results.filter((c) => c.lang === code).map((c) => {
        const src = imageUrl(c.image, 'low');
        const have = owned.cards.has(`${c.lang}/${c.id}`);
        return h('button', {
          class: `result${have ? ' have' : ''}`, type: 'button', title: `${c.name} · ${c.id}`,
          onclick: async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            const keep = await onPick(c);
            btn.disabled = false;
            if (keep === false) btn.classList.add('added');
          },
        },
        src ? h('img', { src, alt: c.name, loading: 'lazy' }) : h('div', { class: 'noimg' }, h('strong', {}, c.name), h('span', {}, c.localId)),
        have ? h('span', { class: 'have-tag' }, 'La tienes') : null,
        h('span', { class: 'result-cap' }, `${c.name} · ${c.id}`));
      })))));
  }

  async function run(p) {
    const q = input.value.trim();
    if (!q && !hasFilters()) { status.textContent = 'Escribe un nombre o elige algún filtro.'; return; }
    page = p;
    status.textContent = 'Buscando…';
    more.hidden = true;
    try {
      const mon = q ? findPokemon(q, await species()) : null;
      const found = await searchCards({
        langs: [...langs], name: mon ? undefined : q || undefined, page, perPage: PER_PAGE,
        filtersFor: (lang) => filtersFor(lang, mon?.id),
      });
      results = p === 1 ? found : results.concat(found);
      const who = mon ? `${displayName(mon.name)} (#${mon.id})` : `«${q}»`;
      status.textContent = results.length
        ? `${results.length} cartas${mon ? ` de ${who}, en todos los idiomas elegidos` : ''}`
        : `No hay cartas ${q ? `de ${who} ` : ''}con estos filtros en los idiomas elegidos.`;
      more.hidden = found.length < PER_PAGE;
      paint();
    } catch (err) {
      status.textContent = errorMessage(err);
    }
  }

  const el = h('div', { class: 'search-panel' },
    h('form', { class: 'search-form', onsubmit: (e) => { e.preventDefault(); run(1); } },
      input, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Buscar')),
    h('details', { class: 'lang-filter', open: true }, h('summary', {}, 'Idiomas'), langChips),
    h('details', { class: 'lang-filter' }, h('summary', {}, 'Filtros'),
      h('div', { class: 'filters' },
        h('label', {}, 'Expansión', setSel),
        h('label', {}, 'Rareza', rarSel),
        h('label', {}, 'Tipo', typeSel),
        h('label', {}, 'Categoría', catSel),
        h('label', {}, 'Artista', artist))),
    status, list, more);

  if (initial.name || initial.dexId) queueMicrotask(() => run(1));
  return { el, focus: () => input.focus(), refreshOwned: () => ownedIndex().then((o) => { owned = o; paint(); }) };
}

/** Buscador en un panel lateral. */
export function openSearch({ title = 'Buscar carta', onPick, initial }) {
  const drawer = h('dialog', { class: 'drawer' });
  const close = () => { drawer.close(); drawer.remove(); };
  const panel = searchPanel({
    initial,
    onPick: async (card) => {
      const keep = await onPick(card);
      if (keep !== false) close();
      return keep;
    },
  });
  drawer.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  drawer.addEventListener('click', (e) => { if (e.target === drawer) close(); });
  drawer.append(h('div', { class: 'drawer-inner' },
    h('header', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')),
    panel.el));
  document.body.append(drawer);
  drawer.showModal();
  panel.focus();
}
