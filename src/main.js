import './styles.css';
import { supabase } from './lib/supabase.js';
import { h } from './ui.js';
import { route, start, go } from './router.js';
import { loginView } from './views/login.js';
import { bindersView } from './views/binders.js';
import { binderView } from './views/binder.js';
import { collectionView } from './views/collection.js';
import { searchView } from './views/searchPage.js';
import { pokedexView } from './views/pokedex.js';

const root = document.getElementById('app');

route(/^\/$/, (el) => bindersView(el));
route(/^\/b\/([\w-]+)$/, (el, id) => binderView(el, id));
route(/^\/coleccion$/, (el) => collectionView(el));
route(/^\/buscar$/, (el) => searchView(el));
route(/^\/pokedex$/, (el) => pokedexView(el));

function setupMissing() {
  root.replaceChildren(h('main', { class: 'center-screen' },
    h('div', { class: 'panel' },
      h('h1', { class: 'brand' }, 'Binder'),
      h('p', {}, 'Falta conectar la app con Supabase.'),
      h('p', { class: 'muted' }, 'Copia .env.example a .env.local y rellena VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY con los datos de tu proyecto (Project Settings → API).'))));
}

function shell(user) {
  const main = h('main', { class: 'content' });
  root.replaceChildren(
    h('header', { class: 'topbar' },
      h('a', { class: 'brand', href: '#/' }, 'Binder'),
      h('nav', {},
        h('a', { href: '#/' }, 'Binders'),
        h('a', { href: '#/coleccion' }, 'Colección'),
        h('a', { href: '#/buscar' }, 'Buscar'),
        h('a', { href: '#/pokedex' }, 'Pokédex')),
      h('div', { class: 'user' },
        h('span', { class: 'muted user-email' }, user.email),
        h('button', { class: 'btn btn-ghost', onclick: () => supabase.auth.signOut() }, 'Salir'))),
    main);
  return main;
}

async function boot() {
  if (!supabase) return setupMissing();
  let current = null;
  const render = async (session) => {
    const user = session?.user ?? null;
    if (user?.id === current) return;
    current = user?.id ?? null;
    if (!user) {
      root.replaceChildren();
      return loginView(root);
    }
    await start(shell(user));
  };
  const { data: { session } } = await supabase.auth.getSession();
  await render(session);
  supabase.auth.onAuthStateChange((_e, s) => {
    if (!s) go('/');
    render(s);
  });
}

boot();
