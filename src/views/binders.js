import * as store from '../lib/store.js';
import { LANGS, listSets, getSet, imageUrl } from '../lib/tcgdex.js';
import { PAGE_SIZES, pagesNeeded } from '../lib/grid.js';
import { h, modal, toast, errorMessage, confirmDialog } from '../ui.js';
import { icon } from './icons.js';
import { exportBinder, parseImport, timeAgo } from '../lib/binderFile.js';
import { go } from '../router.js';
import { formatEur } from '../lib/value.js';
import { coverPicker, applyCover } from './cover.js';


const PREFS_KEY = 'binder:shelf-prefs';
const SORTS = [
  ['touched', 'Última modificación'],
  ['created', 'Fecha de creación'],
  ['name', 'Nombre'],
  ['cards', 'Nº de cartas'],
  ['value', 'Valor'],
  ['progress', 'Progreso'],
];
const SORT_VALUE = {
  touched: (b) => Date.parse(b.touched) || 0,
  created: (b) => Date.parse(b.created_at) || 0,
  name: (b) => b.name.toLocaleLowerCase('es'),
  cards: (b) => b.total,
  value: (b) => b.value,
  progress: (b) => (b.total ? b.owned / b.total : 0),
};

function loadPrefs() {
  try { return { sort: 'touched', desc: true, view: 'grid', ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; }
  catch { return { sort: 'touched', desc: true, view: 'grid' }; }
}

export async function bindersView(root) {
  const prefs = loadPrefs();
  const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  let binders = [];

  const stats = h('p', { class: 'shelf-stats' }, h('span', { class: 'muted' }, 'Cargando…'));
  const fileInput = h('input', { type: 'file', accept: '.json,.csv,application/json,text/csv', hidden: true, onchange: () => importFile(fileInput) });
  const query = h('input', { type: 'search', placeholder: 'Buscar binders…', 'aria-label': 'Buscar binders', oninput: () => paint() });
  const sortSel = h('select', { class: 'shelf-sort', 'aria-label': 'Ordenar binders', onchange: () => { prefs.sort = sortSel.value; savePrefs(); paint(); } },
    SORTS.map(([k, label]) => h('option', { value: k, selected: k === prefs.sort }, label)));
  const dirBtn = h('button', { type: 'button', class: 'tool-btn', onclick: () => { prefs.desc = !prefs.desc; savePrefs(); paintDir(); paint(); } });
  const paintDir = () => {
    dirBtn.replaceChildren(icon(prefs.desc ? 'sortDesc' : 'sortAsc'));
    dirBtn.title = prefs.desc ? 'Descendente' : 'Ascendente';
    dirBtn.setAttribute('aria-label', `Orden ${dirBtn.title.toLowerCase()}`);
  };
  paintDir();
  const viewBtns = ['grid', 'list'].map((v) => h('button', {
    type: 'button', class: 'tool-btn', 'aria-label': v === 'grid' ? 'Vista en cuadrícula' : 'Vista en lista', title: v === 'grid' ? 'Cuadrícula' : 'Lista',
    'aria-pressed': String(prefs.view === v),
    onclick: () => { prefs.view = v; savePrefs(); viewBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(['grid', 'list'][i] === v))); paint(); },
  }, icon(v)));
  const shelf = h('div', { class: 'shelf' });

  root.append(
    h('header', { class: 'shelf-head' },
      h('div', {}, h('h1', {}, 'Mis binders'), stats),
      h('div', { class: 'head-actions' },
        h('button', { class: 'btn btn-with-ico', onclick: () => fileInput.click() }, icon('download'), 'Importar'),
        h('button', { class: 'btn btn-primary btn-with-ico', onclick: () => newBinder() }, icon('plus'), 'Nuevo binder'),
        fileInput)),
    h('div', { class: 'shelf-tools' },
      h('label', { class: 'shelf-search' }, icon('search'), query),
      h('div', { class: 'shelf-tools-right' },
        sortSel, dirBtn,
        h('div', { class: 'tool-seg', role: 'group', 'aria-label': 'Vista' }, viewBtns))),
    shelf);

  function paintStats() {
    const cards = binders.reduce((n, b) => n + b.total, 0);
    const value = binders.reduce((n, b) => n + b.value, 0);
    stats.replaceChildren(
      h('span', {}, h('strong', {}, binders.length), binders.length === 1 ? ' binder' : ' binders'),
      h('span', { class: 'dot' }, '·'),
      h('span', {}, h('strong', {}, cards.toLocaleString('es-ES')), cards === 1 ? ' carta' : ' cartas'),
      ...(value ? [h('span', { class: 'dot' }, '·'), h('span', {}, h('strong', {}, formatEur(value)), ' en valor')] : []));
  }

  function paint() {
    shelf.className = `shelf${prefs.view === 'list' ? ' shelf-list' : ''}`;
    if (!binders.length) {
      shelf.replaceChildren(h('div', { class: 'shelf-empty' },
        h('p', {}, 'Todavía no tienes binders.'),
        h('p', { class: 'muted' }, 'Crea uno libre para colocar lo que quieras, un master set para completar una expansión, o importa uno.'),
        h('button', { class: 'btn btn-primary', onclick: () => newBinder() }, 'Crear mi primer binder')));
      return;
    }
    const q = query.value.trim().toLocaleLowerCase('es');
    const key = SORT_VALUE[prefs.sort] ?? SORT_VALUE.touched;
    const list = binders
      .filter((b) => !q || b.name.toLocaleLowerCase('es').includes(q) || (b.set_name ?? '').toLocaleLowerCase('es').includes(q))
      .sort((a, b) => {
        const x = key(a), y = key(b);
        const c = typeof x === 'string' ? x.localeCompare(y, 'es') : x - y;
        return prefs.desc ? -c : c;
      });
    if (!list.length) {
      shelf.replaceChildren(h('p', { class: 'shelf-empty muted' }, `Ningún binder coincide con «${query.value.trim()}».`));
      return;
    }
    shelf.replaceChildren(...list.map((b) => (prefs.view === 'list' ? listRow(b) : gridCard(b))));
  }

  const pockets = (b) => `Páginas de ${b.rows * b.cols} bolsillos`;
  const cardCount = (b) => (b.kind === 'set' ? `${b.owned}/${b.total} cartas` : `${b.total} ${b.total === 1 ? 'carta' : 'cartas'}`);
  const visibility = () => h('span', { class: 'vis' }, icon('lock'), 'Privado');
  const cover = (b, cls) => withCover(h('div', { class: `cover ${cls}` },
    h('span', { class: 'cover-title' }, b.name),
    b.kind === 'set' && b.set_name ? h('span', { class: 'cover-sub' }, b.set_name) : null), b);
  const badge = (b) => (b.kind === 'set' ? h('span', { class: 'cover-badge' }, 'Master set') : null);

  function gridCard(b) {
    const pct = b.total ? Math.round((b.owned / b.total) * 100) : 0;
    return h('article', { class: 'binder-card' },
      h('a', { class: 'binder-link', href: `#/b/${b.id}`, 'aria-label': `Abrir ${b.name}` },
        cover(b, ''), badge(b)),
      menuButton(b),
      h('div', { class: 'binder-meta' },
        h('a', { class: 'binder-name', href: `#/b/${b.id}` }, b.name),
        h('span', { class: 'binder-pockets' }, pockets(b)),
        h('span', { class: 'binder-foot' },
          h('span', {}, cardCount(b), h('span', { class: 'dot' }, '·'), visibility()),
          h('span', {}, `Actualizado ${timeAgo(b.touched)}`)),
        b.kind === 'set' ? h('div', { class: 'bar', 'aria-label': `${pct}% completado` }, h('span', { style: { width: `${pct}%` } })) : null));
  }

  function listRow(b) {
    return h('article', { class: 'binder-row' },
      h('a', { class: 'binder-row-link', href: `#/b/${b.id}` },
        cover(b, 'cover-mini'),
        h('span', { class: 'binder-row-main' },
          h('span', { class: 'binder-name' }, b.name, b.kind === 'set' ? h('span', { class: 'row-badge' }, 'Master set') : null),
          h('span', { class: 'binder-pockets' }, pockets(b))),
        h('span', { class: 'row-col' }, cardCount(b)),
        h('span', { class: 'row-col row-value' }, b.value ? formatEur(b.value) : '—'),
        h('span', { class: 'row-col' }, visibility()),
        h('span', { class: 'row-col row-time' }, timeAgo(b.touched))),
      menuButton(b));
  }

  function menuButton(b) {
    const menu = h('div', { class: 'binder-menu', hidden: true, role: 'menu' },
      h('button', { role: 'menuitem', onclick: () => { hide(); go(`/b/${b.id}`); } }, icon('book'), 'Abrir'),
      h('button', { role: 'menuitem', onclick: () => { hide(); duplicate(b); } }, icon('copy'), 'Duplicar'),
      h('button', { role: 'menuitem', onclick: () => { hide(); exportOne(b); } }, icon('upload'), 'Exportar'),
      h('button', { role: 'menuitem', class: 'is-danger', onclick: () => { hide(); remove(b); } }, icon('trash'), 'Borrar'));
    const btn = h('button', { type: 'button', class: 'binder-more', 'aria-label': `Opciones de ${b.name}`, 'aria-haspopup': 'menu', onclick: (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      document.querySelectorAll('.binder-menu').forEach((m) => { m.hidden = true; });
      document.querySelectorAll('.binder-more').forEach((m) => m.setAttribute('aria-expanded', 'false'));
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) setTimeout(() => document.addEventListener('click', hide, { once: true }));
    } }, icon('dots'));
    function hide() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    return h('div', { class: 'binder-more-wrap' }, btn, menu);
  }

  async function reload() {
    try {
      binders = await store.listBinders();
    } catch (err) {
      shelf.replaceChildren(h('p', { class: 'form-msg' }, errorMessage(err)));
      return;
    }
    paintStats();
    paint();
  }

  async function exportOne(b) {
    try {
      const data = exportBinder(b, await store.listSlots(b.id));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      const a = h('a', { href: url, download: `${b.name.replace(/[\\/:*?"<>|]+/g, '_')}.binder.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function duplicate(b) {
    try {
      const data = exportBinder(b, await store.listSlots(b.id));
      await createFrom({ ...data.binder, name: `${b.name} (copia)`.slice(0, 80) }, data.slots);
      toast(`«${b.name}» duplicado.`);
      reload();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function remove(b) {
    if (!(await confirmDialog(`Se borrará «${b.name}» con todas sus cartas. No se puede deshacer.`, 'Borrar binder'))) return;
    try {
      await store.deleteBinder(b.id);
      toast(`«${b.name}» borrado.`);
      reload();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function importFile(input) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const { binder, slots } = parseImport(await file.text(), file.name);
      const id = await createFrom(binder, slots);
      toast(`Importado «${binder.name}» con ${slots.filter((s) => s.kind === 'card').length} cartas.`);
      go(`/b/${id}`);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  reload();
}

/** Crea un binder con sus celdas (al importar o duplicar). */
async function createFrom(binder, slots) {
  const size = (binder.rows || 3) * (binder.cols || 3);
  const last = slots.reduce((m, s) => Math.max(m, s.position ?? 0), -1);
  const pages = Math.min(200, Math.max(binder.pages || 1, Math.floor(last / size) + 1));
  const b = await store.createBinder({ ...binder, rows: binder.rows || 3, cols: binder.cols || 3, pages, settings: binder.settings ?? {} });
  await store.bulkInsertSlots(slots.map((s, i) => ({ ...s, position: s.position ?? i, binder_id: b.id })));
  return b.id;
}

function withCover(el, b) { applyCover(el, b); return el; }

function newBinder() {
  return modal('Nuevo binder', (close) => {
    let kind = 'free';
    let size = PAGE_SIZES[1];
    const coverSel = coverPicker();
    let chosenSet = null;

    const name = h('input', { required: true, maxLength: 80, placeholder: 'Ej. Mis favoritas' });
    const pages = h('input', { type: 'number', min: 1, max: 200, value: 10 });
    const lang = h('select', {}, LANGS.map((l) => h('option', { value: l.code }, l.label)));
    const setFilter = h('input', { type: 'search', placeholder: 'Busca la expansión…' });
    const setList = h('div', { class: 'set-list' });
    const msg = h('p', { class: 'form-msg', role: 'alert' });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Crear binder');
    let sets = [];

    const paintSets = () => {
      const q = setFilter.value.trim().toLowerCase();
      const shown = sets.filter((s) => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)).slice(0, 60);
      setList.replaceChildren(...shown.map((s) => h('button', {
        type: 'button',
        class: `set-item${chosenSet?.id === s.id ? ' selected' : ''}`,
        onclick: () => { chosenSet = s; if (!name.value) name.value = s.name; paintSets(); },
      },
      s.logo ? h('img', { src: `${s.logo}.webp`, alt: '', loading: 'lazy' }) : h('span', { class: 'set-noimg' }),
      h('span', {}, s.name),
      h('span', { class: 'muted' }, `${s.cardCount?.total ?? '?'} cartas`))));
      if (!shown.length) setList.replaceChildren(h('p', { class: 'muted' }, sets.length ? 'Ninguna expansión coincide.' : 'Cargando expansiones…'));
    };

    const loadSets = async () => {
      sets = [];
      chosenSet = null;
      paintSets();
      try {
        sets = (await listSets(lang.value)).reverse();
      } catch (err) {
        setList.replaceChildren(h('p', { class: 'form-msg' }, `No se pudieron cargar las expansiones: ${errorMessage(err)}`));
        return;
      }
      paintSets();
    };
    lang.onchange = loadSets;
    setFilter.oninput = paintSets;

    const setBox = h('div', { class: 'set-box', hidden: true },
      h('label', {}, 'Idioma de las cartas', lang), setFilter, setList);

    const kindPicker = h('div', { class: 'seg', role: 'radiogroup' },
      [['free', 'Libre', 'Colocas lo que quieras'], ['set', 'Master set', 'Una expansión entera en orden']].map(([k, label, hint]) =>
        h('button', {
          type: 'button', role: 'radio', class: 'seg-opt', 'aria-checked': String(k === kind),
          onclick: (e) => {
            kind = k;
            kindPicker.querySelectorAll('.seg-opt').forEach((b) => b.setAttribute('aria-checked', 'false'));
            e.currentTarget.setAttribute('aria-checked', 'true');
            setBox.hidden = k !== 'set';
            if (k === 'set' && !sets.length) loadSets();
          },
        }, h('strong', {}, label), h('span', {}, hint))));

    const sizePicker = h('div', { class: 'chips' }, PAGE_SIZES.map((s) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(s === size),
      onclick: (e) => {
        size = s;
        sizePicker.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        e.currentTarget.setAttribute('aria-pressed', 'true');
      },
    }, `${s.cols}×${s.rows}`)));


    return h('form', {
      class: 'modal-body form',
      onsubmit: async (e) => {
        e.preventDefault();
        if (kind === 'set' && !chosenSet) { msg.textContent = 'Elige una expansión.'; return; }
        submit.disabled = true;
        submit.textContent = 'Creando…';
        try {
          const { cover_color: color, cover } = await coverSel.value();
          const id = await createBinder({ kind, name: name.value.trim(), size, color, cover, pages: Number(pages.value) || 10, lang: lang.value, set: chosenSet });
          close(id);
          go(`/b/${id}`);
        } catch (err) {
          msg.textContent = errorMessage(err);
          submit.disabled = false;
          submit.textContent = 'Crear binder';
        }
      },
    },
    h('fieldset', {}, h('legend', {}, 'Tipo'), kindPicker),
    setBox,
    h('label', {}, 'Nombre', name),
    h('fieldset', {}, h('legend', {}, 'Bolsillos por página'), sizePicker),
    h('label', {}, 'Páginas', pages, h('span', { class: 'hint' }, 'En un master set se añaden las que hagan falta.')),
    h('fieldset', {}, h('legend', {}, 'Portada'), coverSel.el),
    msg,
    h('div', { class: 'actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Cancelar'),
      submit));
  }, { wide: true });
}

async function createBinder({ kind, name, size, color, cover, pages, lang, set }) {
  const settings = cover ? { cover } : {};
  if (kind === 'free') {
    const b = await store.createBinder({ name, kind, rows: size.rows, cols: size.cols, pages, cover_color: color, settings });
    return b.id;
  }
  const full = await getSet(lang, set.id);
  const cards = full.cards ?? [];
  const b = await store.createBinder({
    name, kind, lang, set_id: set.id, set_name: full.name, cover_color: color, settings,
    rows: size.rows, cols: size.cols, pages: pagesNeeded(cards.length, size.rows, size.cols, 1),
  });
  await store.bulkInsertSlots(cards.map((c, i) => ({
    binder_id: b.id, position: i, kind: 'card', owned: false,
    card_id: c.id, card_lang: lang, card_name: c.name, card_number: String(c.localId), card_image: c.image ?? null, set_name: full.name,
  })));
  toast(`Binder creado con ${cards.length} cartas de ${full.name}.`);
  return b.id;
}

