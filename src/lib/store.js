// Lectura y escritura en Supabase. Se guarda por celda, nunca el binder entero.
import { supabase } from './supabase.js';
import { freePositions } from './grid.js';

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export async function listBinders() {
  const binders = check(await supabase.from('binders').select('*').order('created_at', { ascending: false }));
  const slots = check(await supabase.from('slots').select('binder_id, kind, owned, price_eur'));
  return binders.map((b) => {
    const mine = slots.filter((s) => s.binder_id === b.id && s.kind === 'card');
    const value = mine.reduce((sum, s) => sum + (s.owned && s.price_eur != null ? Number(s.price_eur) : 0), 0);
    return { ...b, total: mine.length, owned: mine.filter((s) => s.owned).length, value };
  });
}

export async function getBinder(id) {
  return check(await supabase.from('binders').select('*').eq('id', id).single());
}

export async function createBinder(data) {
  return check(await supabase.from('binders').insert(data).select().single());
}

export async function updateBinder(id, patch) {
  return check(await supabase.from('binders').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select().single());
}

export async function deleteBinder(id) {
  check(await supabase.from('binders').delete().eq('id', id));
}

export async function listSlots(binderId) {
  return check(await supabase.from('slots').select('*').eq('binder_id', binderId).order('position'));
}

export async function insertSlot(slot) {
  return check(await supabase.from('slots').insert(slot).select().single());
}

export async function updateSlot(id, patch) {
  return check(await supabase.from('slots').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select().single());
}

export async function bulkInsertSlots(rows) {
  for (let i = 0; i < rows.length; i += 500) {
    check(await supabase.from('slots').insert(rows.slice(i, i + 500)));
  }
}

export async function moveSlots(changes) {
  if (changes.length) check(await supabase.rpc('move_slots', { changes }));
}

export async function deleteSlot(id) {
  check(await supabase.from('slots').delete().eq('id', id));
}

/** Todas las cartas que tienes, en todos tus binders (la Colección). */
export async function listOwned() {
  return check(await supabase.from('slots').select('*, binders(name)').eq('kind', 'card').eq('owned', true).order('acquired_at', { ascending: false, nullsFirst: false }));
}

/** Identificadores de las cartas que tienes, para marcar «la tienes» en buscador y Pokédex. */
export async function ownedIndex() {
  const rows = check(await supabase.from('slots').select('card_id, card_lang, dex_ids').eq('kind', 'card').eq('owned', true));
  const cards = new Set(rows.map((r) => `${r.card_lang}/${r.card_id}`));
  const dex = new Set(rows.flatMap((r) => r.dex_ids ?? []));
  return { cards, dex };
}

export async function setOwnedForBinder(binderId, owned) {
  const patch = { owned, updated_at: new Date().toISOString() };
  if (owned) patch.acquired_at = new Date().toISOString().slice(0, 10);
  const q = supabase.from('slots').update(patch).eq('binder_id', binderId).eq('kind', 'card').eq('owned', !owned);
  return check(await (owned ? q.is('acquired_at', null) : q).select());
}

export async function listBindersBasic() {
  return check(await supabase.from('binders').select('id, name, rows, cols, pages, cover_color').order('created_at', { ascending: false }));
}

/** Pone varias cartas en los primeros huecos libres (desde `start`), añadiendo páginas si hace falta. */
export async function addCardsToBinder(binder, rows, start = 0) {
  const used = check(await supabase.from('slots').select('position').eq('binder_id', binder.id));
  const positions = freePositions(used, rows.length, start);
  const size = binder.rows * binder.cols;
  const needed = Math.floor(Math.max(...positions) / size) + 1;
  let updated = binder;
  if (needed > binder.pages) updated = await updateBinder(binder.id, { pages: needed });
  const inserted = check(await supabase.from('slots').insert(rows.map((r, i) => ({ ...r, binder_id: binder.id, position: positions[i] }))).select());
  return { binder: updated, slots: inserted };
}

/** Pone una carta en el primer hueco libre del binder, añadiendo una página si hace falta. */
export async function addCardToBinder(binder, row) {
  const used = new Set(check(await supabase.from('slots').select('position').eq('binder_id', binder.id)).map((r) => r.position));
  let position = 0;
  while (used.has(position)) position++;
  const size = binder.rows * binder.cols;
  if (position >= binder.pages * size) await updateBinder(binder.id, { pages: Math.floor(position / size) + 1 });
  return insertSlot({ ...row, binder_id: binder.id, position });
}
