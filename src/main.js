import './styles.css';
import { supabase } from './lib/supabase.js';
import { h } from './ui.js';
import { route, start, go } from './router.js';
import { loginView } from './views/login.js';
import { bindersView } from './views/binders.js';
import { binderView } from './views/binder.js';
import { collectionView } from './views/collection.js';
import { wishlistView } from './views/wishlist.js';
import { searchView } from './views/searchPage.js';
import { pokedexView } from './views/pokedex.js';
import { applyTheme } from './lib/theme.js';
import { mountBackdrop } from './views/backdrop.js';
import { openCustomize } from './views/customize.js';
import { loadNames } from './lib/latinName.js';

applyTheme();
const namesReady = loadNames();

const root = document.getElementById('app');

route(/^\/$/, (el) => bindersView(el));
route(/^\/b\/([\w-]+)$/, (el, id) => binderView(el, id));
route(/^\/coleccion$/, (el) => collectionView(el));
route(/^\/deseados$/, (el) => wishlistView(el));
route(/^\/buscar(?:\?(.*))?$/, (el, q) => searchView(el, q));
route(/^\/pokedex$/, (el) => pokedexView(el));

function setupMissing() {
  root.replaceChildren(h('main', { class: 'center-screen' },
    h('div', { class: 'panel' },
      h('h1', { class: 'brand' }, 'Binder'),
      h('p', {}, 'Falta conectar la app con Supabase.'),
      h('p', { class: 'muted' }, 'Copia .env.example a .env.local y rellena VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY con los datos de tu proyecto (Project Settings → API).'))));
}

const NAV = [
  { href: '#/', label: 'Binders', match: /^#?\/?$|^#\/b\// },
  { href: '#/coleccion', label: 'Colección', match: /^#\/coleccion/ },
  { href: '#/deseados', label: 'Deseados', match: /^#\/deseados/ },
  { href: '#/buscar', label: 'Cartas', match: /^#\/buscar/ },
  { href: '#/pokedex', label: 'Pokédex', match: /^#\/pokedex/ },
];

const logoMark = () => h('span', { class: 'logo-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));

let backdrop = null;

function shell(user) {
  const main = h('main', { class: 'content' });
  const name = user.user_metadata?.name || user.email.split('@')[0];
  const links = NAV.map((n) => h('a', { href: n.href, class: 'nav-link' }, n.label));
  const markActive = () => links.forEach((a, i) => a.setAttribute('aria-current', NAV[i].match.test(location.hash || '#/') ? 'page' : 'false'));
  window.addEventListener('hashchange', markActive);
  markActive();

  const search = h('input', { type: 'search', placeholder: 'Busca cartas, Pokémon o artistas', 'aria-label': 'Buscar cartas' });
  const searchForm = h('form', {
    class: 'top-search', role: 'search',
    onsubmit: (e) => { e.preventDefault(); const q = search.value.trim(); location.hash = `#/buscar${q ? `?q=${encodeURIComponent(q)}` : ''}`; search.value = ''; search.blur(); },
  }, h('span', { class: 'top-search-icon', 'aria-hidden': 'true' }), search, h('kbd', {}, '/'));
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.target.closest('input, textarea, select, [contenteditable]') && !document.querySelector('dialog[open]')) { e.preventDefault(); search.focus(); }
  });

  const menu = h('div', { class: 'user-menu', hidden: true, role: 'menu' },
    h('div', { class: 'user-menu-head' }, h('strong', {}, name), h('span', { class: 'muted' }, user.email)),
    h('button', { role: 'menuitem', onclick: () => { menu.hidden = true; openCustomize(); } }, 'Personalizar'),
    h('button', { role: 'menuitem', onclick: () => { menu.hidden = true; location.hash = '#/coleccion'; } }, 'Mi colección'),
    h('button', { role: 'menuitem', onclick: () => { menu.hidden = true; location.hash = '#/deseados'; } }, 'Lista de deseados'),
    h('button', { role: 'menuitem', class: 'danger', onclick: () => supabase.auth.signOut() }, 'Salir'));
  const userBtn = h('button', {
    class: 'user-chip', 'aria-haspopup': 'menu',
    onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; },
  }, h('span', { class: 'avatar' }, [...name][0].toUpperCase()), h('span', { class: 'user-name' }, name), h('span', { class: 'chev', 'aria-hidden': 'true' }));
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.hidden = true; });

  root.replaceChildren(
    h('header', { class: 'topbar' },
      h('a', { class: 'brand', href: '#/' }, logoMark(), h('span', {}, 'Binder')),
      h('span', { class: 'top-sep', 'aria-hidden': 'true' }),
      searchForm,
      h('nav', { class: 'top-nav' }, links),
      h('div', { class: 'top-right' },
        h('button', { class: 'icon-btn theme-btn', 'aria-label': 'Personalizar colores y fondo', title: 'Personalizar', onclick: openCustomize }),
        h('span', { class: 'top-sep', 'aria-hidden': 'true' }),
        h('div', { class: 'user-wrap' }, userBtn, menu))),
    main);
  return main;
}

async function boot() {
  if (!supabase) return setupMissing();
  backdrop ??= mountBackdrop();
  let current = null;
  const render = async (session) => {
    const user = session?.user ?? null;
    if (user?.id === current) return;
    current = user?.id ?? null;
    if (!user) {
      root.replaceChildren();
      return loginView(root);
    }
    await namesReady;
    await start(shell(user));
    if (backdrop && document.querySelector('.backdrop')?.dataset.mode === 'collection') backdrop.refresh();
  };
  const { data: { session } } = await supabase.auth.getSession();
  await render(session);
  supabase.auth.onAuthStateChange((_e, s) => {
    if (!s) go('/');
    render(s);
  });
}

boot();
