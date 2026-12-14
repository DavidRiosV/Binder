// Apartado Buscar: buscador de cartas a pantalla completa.
import { h } from '../ui.js';
import { searchPanel } from './search.js';
import { addToBinder } from './addTo.js';

export function searchView(root) {
  const panel = searchPanel({
    onPick: async (card) => {
      const added = await addToBinder(card);
      if (added) panel.refreshOwned();
      return false;
    },
  });
  root.append(
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Buscar cartas'),
        h('p', { class: 'muted' }, 'Escribe el nombre de un Pokémon en español o inglés y verás sus cartas en todos los idiomas que elijas, también en japonés o chino.'))),
    h('div', { class: 'search-page' }, panel.el));
  panel.focus();
}
