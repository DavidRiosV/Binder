// Exportar e importar binders: un JSON propio (copia completa) o un CSV sencillo de cartas.

export const FORMAT = 'binder-export';
const BINDER_KEYS = ['name', 'kind', 'lang', 'set_id', 'set_name', 'rows', 'cols', 'pages', 'cover_color', 'settings'];
const SLOT_SKIP = new Set(['id', 'binder_id', 'owner', 'updated_at', 'created_at']);

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/** Copia completa de un binder y sus celdas, sin ids ni dueño. */
export function exportBinder(binder, slots) {
  return {
    format: FORMAT,
    version: 1,
    exported_at: new Date().toISOString(),
    binder: pick(binder, BINDER_KEYS),
    slots: slots.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !SLOT_SKIP.has(k)))),
  };
}

/** Separa una línea CSV respetando comillas. */
export function splitCsvLine(line, sep) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

const HEADERS = {
  card_id: ['card_id', 'id', 'tcgdex_id', 'card id'],
  card_lang: ['lang', 'language', 'idioma', 'card_lang'],
  card_name: ['name', 'nombre', 'card_name', 'card name', 'carta'],
  card_number: ['number', 'numero', 'número', 'card_number', 'no', 'nº'],
  set_name: ['set', 'set_name', 'expansion', 'expansión', 'set name'],
  owned: ['owned', 'tengo', 'la tengo', 'have'],
  quantity: ['quantity', 'qty', 'cantidad', 'count'],
};
const YES = new Set(['1', 'true', 'yes', 'si', 'sí', 'x', 'y']);

/** Convierte un CSV de cartas en celdas. Las columnas se reconocen por nombre (inglés o español). */
export function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('El CSV no tiene cartas.');
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const head = splitCsvLine(lines[0], sep).map((x) => x.toLowerCase());
  const col = Object.fromEntries(Object.entries(HEADERS).map(([key, names]) => [key, head.findIndex((x) => names.includes(x))]));
  if (col.card_id < 0 && col.card_name < 0) throw new Error('El CSV necesita una columna «card_id» o «name».');
  const slots = [];
  for (const line of lines.slice(1)) {
    const v = splitCsvLine(line, sep);
    const get = (k) => (col[k] >= 0 ? v[col[k]] ?? '' : '');
    if (!get('card_id') && !get('card_name')) continue;
    const qty = Math.min(Math.max(parseInt(get('quantity'), 10) || 1, 1), 50);
    const row = {
      kind: 'card',
      card_id: get('card_id') || null,
      card_lang: get('card_lang') || 'en',
      card_name: get('card_name') || get('card_id'),
      card_number: get('card_number') || null,
      set_name: get('set_name') || null,
      owned: col.owned < 0 ? true : YES.has(get('owned').toLowerCase()),
    };
    for (let i = 0; i < qty; i++) slots.push({ ...row });
  }
  if (!slots.length) throw new Error('El CSV no tiene cartas.');
  return slots;
}

/** Lee un archivo exportado (JSON) o un CSV y devuelve { binder, slots } listos para crear. */
export function parseImport(text, fileName = 'Importado') {
  const base = fileName.replace(/\.[^.]+$/, '').slice(0, 80) || 'Importado';
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    let data;
    try { data = JSON.parse(trimmed); } catch { throw new Error('El archivo JSON no es válido.'); }
    if (data.format !== FORMAT || !data.binder || !Array.isArray(data.slots)) throw new Error('Este JSON no es una copia de un binder.');
    return { binder: { ...pick(data.binder, BINDER_KEYS), name: data.binder.name || base }, slots: data.slots };
  }
  const slots = parseCsv(text).map((s, i) => ({ ...s, position: i }));
  return { binder: { name: base, kind: 'free', rows: 3, cols: 3 }, slots };
}

/** "hace 5 min", "hace 21 h", "hace 3 días"… */
export function timeAgo(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!t) return '';
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return 'ahora mismo';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
  const m = Math.floor(d / 30);
  if (m < 12) return `hace ${m} ${m === 1 ? 'mes' : 'meses'}`;
  const y = Math.floor(d / 365);
  return `hace ${y} ${y === 1 ? 'año' : 'años'}`;
}
