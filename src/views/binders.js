import * as store from '../lib/store.js';
import { LANGS, listSets, getSet, imageUrl } from '../lib/tcgdex.js';
import { PAGE_SIZES, pagesNeeded } from '../lib/grid.js';
import { h, modal, toast, errorMessage } from '../ui.js';
import { go } from '../router.js';
import { formatEur } from '../lib/value.js';

const COVERS = ['#e4572e', '#2e86ab', '#3d9970', '#8e5bd6', '#f2b630', '#c8463c', '#1d2a44', '#d65b9a'];

export async function bindersView(root) {
  const grid = h('div', { class: 'shelf' }, h('p', { class: 'muted' }, 'Cargando tus binders…'));
  root.append(
    h('div', { class: 'page-head' },
      h('h1', {}, 'Mis binders'),
      h('button', { class: 'btn btn-primary', onclick: () => newBinder() }, 'Nuevo binder')),
    grid);

  let binders;
  try {
    binders = await store.listBinders();
  } catch (err) {
    grid.replaceChildren(h('p', { class: 'form-msg' }, errorMessage(err)));
    return;
  }

  if (!binders.length) {
    grid.replaceChildren(h('div', { class: 'shelf-empty' },
      h('p', {}, 'Todavía no tienes binders.'),
      h('p', { class: 'muted' }, 'Crea uno libre para colocar lo que quieras, o un master set para completar una expansión.'),
      h('button', { class: 'btn btn-primary', onclick: () => newBinder() }, 'Crear mi primer binder')));
    return;
  }

  grid.replaceChildren(...binders.map((b) => {
    const pct = b.total ? Math.round((b.owned / b.total) * 100) : 0;
    return h('a', { class: 'binder-card', href: `#/b/${b.id}` },
      h('div', { class: 'cover', style: { '--cover': b.cover_color } },
        h('span', { class: 'cover-title' }, b.name),
        b.kind === 'set' && b.set_name ? h('span', { class: 'cover-sub' }, b.set_name) : null),
      h('div', { class: 'binder-meta' },
        h('span', { class: 'meta-row' }, h('span', {}, `${b.owned}/${b.total} cartas`), b.value ? h('span', {}, formatEur(b.value)) : null),
        h('div', { class: 'bar', 'aria-label': `${pct}% completado` }, h('span', { style: { width: `${pct}%` } }))));
  }));
}

function newBinder() {
  return modal('Nuevo binder', (close) => {
    let kind = 'free';
    let size = PAGE_SIZES[1];
    let color = COVERS[0];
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

    const colorPicker = h('div', { class: 'chips' }, COVERS.map((c) => h('button', {
      type: 'button', class: 'swatch', style: { background: c }, 'aria-label': `Color ${c}`, 'aria-pressed': String(c === color),
      onclick: (e) => {
        color = c;
        colorPicker.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        e.currentTarget.setAttribute('aria-pressed', 'true');
      },
    })));

    return h('form', {
      class: 'modal-body form',
      onsubmit: async (e) => {
        e.preventDefault();
        if (kind === 'set' && !chosenSet) { msg.textContent = 'Elige una expansión.'; return; }
        submit.disabled = true;
        submit.textContent = 'Creando…';
        try {
          const id = await createBinder({ kind, name: name.value.trim(), size, color, pages: Number(pages.value) || 10, lang: lang.value, set: chosenSet });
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
    h('fieldset', {}, h('legend', {}, 'Color de la portada'), colorPicker),
    msg,
    h('div', { class: 'actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Cancelar'),
      submit));
  }, { wide: true });
}

async function createBinder({ kind, name, size, color, pages, lang, set }) {
  if (kind === 'free') {
    const b = await store.createBinder({ name, kind, rows: size.rows, cols: size.cols, pages, cover_color: color });
    return b.id;
  }
  const full = await getSet(lang, set.id);
  const cards = full.cards ?? [];
  const b = await store.createBinder({
    name, kind, lang, set_id: set.id, set_name: full.name, cover_color: color,
    rows: size.rows, cols: size.cols, pages: pagesNeeded(cards.length, size.rows, size.cols, 1),
  });
  await store.bulkInsertSlots(cards.map((c, i) => ({
    binder_id: b.id, position: i, kind: 'card', owned: false,
    card_id: c.id, card_lang: lang, card_name: c.name, card_number: String(c.localId), card_image: c.image ?? null, set_name: full.name,
  })));
  toast(`Binder creado con ${cards.length} cartas de ${full.name}.`);
  return b.id;
}

