// Fotos propias de las celdas: se reducen en el navegador antes de subirlas.
import { supabase } from './supabase.js';

const MAX_SIDE = 1000;

export async function resize(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
}

export async function upload(blob) {
  const { data: { user } } = await supabase.auth.getUser();
  const path = `${user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

const cache = new Map();

/** Una celda puede guardar una imagen subida (ruta en Storage) o un enlace a una imagen de internet. */
export const isLink = (path) => /^https?:\/\//.test(path ?? '');

export async function url(path) {
  if (isLink(path)) return path;
  if (cache.has(path)) return cache.get(path);
  const { data, error } = await supabase.storage.from('photos').createSignedUrl(path, 60 * 60 * 24);
  if (error) throw new Error(error.message);
  cache.set(path, data.signedUrl);
  return data.signedUrl;
}

export async function remove(path) {
  if (path && !isLink(path)) await supabase.storage.from('photos').remove([path]);
}
