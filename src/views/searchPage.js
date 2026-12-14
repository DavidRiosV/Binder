// Apartado Buscar: la misma ventana de añadir cartas, a toda la página; al final eliges el binder.
import { openCardPicker } from './cardPicker.js';
import { addManyToBinder } from './addTo.js';

export function searchView(root, query = '') {
  const q = new URLSearchParams(query).get('q') ?? '';
  openCardPicker({
    title: 'Buscar cartas',
    container: root,
    initial: { name: q },
    commitLabel: (n) => (n ? `Poner ${n} en un binder` : 'Poner en un binder'),
    onAdd: (cards, { owned }) => addManyToBinder(cards, owned),
  });
}
