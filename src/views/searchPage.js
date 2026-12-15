// Apartado Buscar: la misma ventana de añadir cartas, a toda la página; al final eliges el binder.
import { openCardPicker } from './cardPicker.js';
import { addManyToBinder, cardRow } from './addTo.js';
import { addCardsToCollection, addCardsToWishlist } from '../lib/store.js';
import { toast } from '../ui.js';

export function searchView(root, query = '') {
  const q = new URLSearchParams(query).get('q') ?? '';
  openCardPicker({
    title: 'Buscar cartas',
    container: root,
    initial: { name: q },
    commitLabel: (n) => (n ? `Poner ${n} en un binder` : 'Poner en un binder'),
    onAdd: (cards, { owned }) => addManyToBinder(cards, owned),
    onAddWishlist: async (cards) => {
      await addCardsToWishlist(cards.map((c) => cardRow(c, false)));
      toast(cards.length === 1 ? 'Añadida a tu lista de deseados.' : `${cards.length} cartas añadidas a tu lista de deseados.`);
    },
    onAddCollection: async (cards) => {
      await addCardsToCollection(cards.map((c) => cardRow(c, true)));
      toast(cards.length === 1 ? 'Carta añadida a tu colección.' : `${cards.length} cartas añadidas a tu colección.`);
    },
  });
}
