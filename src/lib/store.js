// Lectura y escritura en Supabase. Se guarda por celda, nunca el binder entero.
import { supabase } from './supabase.js';

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export async function listBinders() {
  const binders = check(await supabase.from('binders').select('*').order('created_at', { ascending: false }));
  const slots = check(await supabase.from('slots').select('binder_id, kind, owned'));
  return binders.map((b) => {
    const mine = slots.filter((s) => s.binder_id === b.id && s.kind === 'card');
    return { ...b, total: mine.length, owned: mine.filter((s) => s.owned).length };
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
