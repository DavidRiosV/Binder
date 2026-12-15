// Apartado Cartas: la ventana de buscar cartas de siempre, a toda la página, con sus acciones de siempre.
import { openCardPicker } from './cardPicker.js';

export function searchView(root, query = '') {
  const q = new URLSearchParams(query).get('q') ?? '';
  openCardPicker({ title: 'Buscar cartas', container: root, initial: { name: q } });
}
