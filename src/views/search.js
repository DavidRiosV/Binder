import { LANGS, searchCards, imageUrl, langLabel } from '../lib/tcgdex.js';
import { h, errorMessage } from '../ui.js';

const PER_PAGE = 30;
let lastLangs = ['es', 'en'];

/**
 * Panel lateral de búsqueda de cartas.
 * onPick(card) se llama al elegir una carta; si devuelve false, el panel sigue abierto para añadir más.
 */
export function openSearch({ title = 'Buscar carta', onPick }) {
  const langs = new Set(lastLangs);
  let page = 1;
  let results = [];

  const input = h('input', { type: 'search', placeholder: 'Nombre de la carta: Pikachu, ピカチュウ, 皮卡丘…', autofocus: true });
  const list = h('div', { class: 'results' });
  const status = h('p', { class: 'muted search-status' }, 'Escribe un nombre y pulsa Buscar.');
  const more = h('button', { class: 'btn', hidden: true, onclick: () => run(page + 1) }, 'Cargar más');

  const langChips = h('div', { class: 'chips' }, LANGS.map((l) => h('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(langs.has(l.code)),
    onclick: (e) => {
      if (langs.has(l.code)) { if (langs.size > 1) langs.delete(l.code); } else langs.add(l.code);
      e.currentTarget.setAttribute('aria-pressed', String(langs.has(l.code)));
      lastLangs = [...langs];
    },
  }, l.label)));

  const paint = () => {
    // Agrupado por idioma, en el orden de la lista de idiomas
    const order = LANGS.map((l) => l.code);
    const groups = order.filter((code) => results.some((c) => c.lang === code));
    list.replaceChildren(...groups.map((code) => h('section', { class: 'lang-group' },
      h('h3', {}, `${langLabel(code)} `, h('span', { class: 'muted' }, `(${results.filter((c) => c.lang === code).length})`)),
      h('div', { class: 'result-grid' }, results.filter((c) => c.lang === code).map((c) => {
        const src = imageUrl(c.image, 'low');
        return h('button', {
          class: 'result', type: 'button', title: `${c.name} · ${c.id}`,
          onclick: async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            const keepOpen = (await onPick(c)) === false;
            btn.disabled = false;
            if (keepOpen) btn.classList.add('added');
            else close();
          },
        },
        src ? h('img', { src, alt: c.name, loading: 'lazy' }) : h('div', { class: 'noimg' }, h('strong', {}, c.name), h('span', {}, c.localId)),
        h('span', { class: 'result-cap' }, `${c.name} · ${c.id}`));
      })))));
  };

  async function run(p) {
    const q = input.value.trim();
    if (!q) return;
    page = p;
    status.textContent = 'Buscando…';
    more.hidden = true;
    try {
      const found = await searchCards({ langs: [...langs], name: q, page, perPage: PER_PAGE });
      results = p === 1 ? found : results.concat(found);
      status.textContent = results.length ? `${results.length} cartas` : `No hay cartas con «${q}» en los idiomas elegidos. Prueba con el nombre en ese idioma o añade más idiomas.`;
      more.hidden = found.length < PER_PAGE;
      paint();
    } catch (err) {
      status.textContent = errorMessage(err);
    }
  }

  const drawer = h('dialog', { class: 'drawer' });
  const close = () => { drawer.close(); drawer.remove(); };
  drawer.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  drawer.addEventListener('click', (e) => { if (e.target === drawer) close(); });
  drawer.append(h('div', { class: 'drawer-inner' },
    h('header', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')),
    h('form', { class: 'search-form', onsubmit: (e) => { e.preventDefault(); run(1); } },
      input, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Buscar')),
    h('details', { class: 'lang-filter', open: true }, h('summary', {}, 'Idiomas'), langChips),
    status, list, more));
  document.body.append(drawer);
  drawer.showModal();
}
