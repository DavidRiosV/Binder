// Personalización: color de acento, tono de la piel del álbum y fondo de cartas. Se guarda en el navegador.

export const ACCENTS = [
  { id: 'oro', label: 'Oro', color: '#f2b630' },
  { id: 'fuego', label: 'Fuego', color: '#ff6a3d' },
  { id: 'agua', label: 'Agua', color: '#45b3ff' },
  { id: 'planta', label: 'Planta', color: '#5fd068' },
  { id: 'psiquico', label: 'Psíquico', color: '#c084fc' },
  { id: 'hada', label: 'Hada', color: '#ff8cc6' },
];

export const TONES = [
  { id: 'marino', label: 'Marino', base: '#1d2a44', raised: '#263759', line: '#33466f' },
  { id: 'noche', label: 'Noche', base: '#0f1117', raised: '#181b24', line: '#272b37' },
  { id: 'bosque', label: 'Bosque', base: '#14251f', raised: '#1b3229', line: '#2a483b' },
  { id: 'vino', label: 'Vino', base: '#28141f', raised: '#371c2b', line: '#4f2a3f' },
];

export const BACKGROUNDS = [
  { id: 'random', label: 'Cartas aleatorias', hint: 'Cartas de expansiones recientes, distintas cada día' },
  { id: 'collection', label: 'Mi colección', hint: 'Las cartas que tienes marcadas como obtenidas' },
  { id: 'plain', label: 'Liso', hint: 'Sin cartas detrás' },
];

const KEY = 'binder:theme';
const DEFAULTS = { accent: 'oro', tone: 'marino', background: 'random', motion: true };

export function loadTheme() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEFAULTS }; }
}

const listeners = new Set();
export function onThemeChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function saveTheme(patch) {
  const t = { ...loadTheme(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(t));
  applyTheme(t);
  for (const fn of listeners) fn(t, patch);
  return t;
}

/** Texto legible sobre un color: oscuro sobre colores claros, claro sobre oscuros. */
export function inkOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.3 ? '#14161c' : '#ffffff';
}

export function applyTheme(t = loadTheme()) {
  const accent = ACCENTS.find((a) => a.id === t.accent) ?? ACCENTS[0];
  const tone = TONES.find((x) => x.id === t.tone) ?? TONES[0];
  const s = document.documentElement.style;
  s.setProperty('--marigold', accent.color);
  s.setProperty('--accent-ink', inkOn(accent.color));
  s.setProperty('--leather', tone.base);
  s.setProperty('--leather-2', tone.raised);
  s.setProperty('--leather-3', tone.line);
  document.documentElement.dataset.motion = t.motion ? 'on' : 'off';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tone.base);
}
