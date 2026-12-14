// Completa en segundo plano los datos de las cartas (expansión, año, rareza, precio…).
import { fetchDetails } from './tcgdex.js';
import { updateSlot } from './store.js';

const DAY = 24 * 60 * 60 * 1000;

export function needsDetails(slot, now = Date.now()) {
  if (slot.kind !== 'card' || !slot.card_id) return false;
  if (!slot.details_at) return true;
  return !slot.price_updated_at || now - Date.parse(slot.price_updated_at) > DAY;
}

/**
 * Pide los detalles de las cartas que los necesitan, de 4 en 4, y los guarda.
 * onUpdate(slot) se llama con cada celda actualizada. Devuelve una función para cancelar.
 */
export function enrich(slots, onUpdate) {
  let cancelled = false;
  const queue = slots.filter((s) => needsDetails(s));
  const worker = async () => {
    while (!cancelled && queue.length) {
      const slot = queue.shift();
      try {
        const details = await fetchDetails(slot.card_lang, slot.card_id);
        if (!details.card_image) delete details.card_image;
        const saved = await updateSlot(slot.id, details);
        Object.assign(slot, saved);
        if (!cancelled) onUpdate(slot);
      } catch { /* sin conexión o carta desconocida: se reintentará otro día */ }
    }
  };
  for (let i = 0; i < 4; i++) worker();
  return () => { cancelled = true; };
}
