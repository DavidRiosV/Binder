// Panel «Personalizar»: color de acento, tono y fondo de la web.
import { ACCENTS, TONES, BACKGROUNDS, loadTheme, saveTheme } from '../lib/theme.js';
import { h } from '../ui.js';

export function openCustomize() {
  const drawer = h('dialog', { class: 'drawer panel-drawer' });
  const close = () => { drawer.close(); drawer.remove(); };
  drawer.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  drawer.addEventListener('click', (e) => { if (e.target === drawer) close(); });
  const body = h('div', { class: 'panel-body' });
  const set = (patch) => { saveTheme(patch); render(); };

  function render() {
    const t = loadTheme();
    body.replaceChildren(
      h('section', {},
        h('h3', {}, 'Color de acento'),
        h('p', { class: 'muted' }, 'Botones, precios y detalles.'),
        h('div', { class: 'accent-row' }, ACCENTS.map((a) => h('button', {
          type: 'button', class: 'accent-opt', 'aria-pressed': String(t.accent === a.id), style: { '--c': a.color },
          onclick: () => set({ accent: a.id }),
        }, h('span', { class: 'accent-dot' }), a.label)))),
      h('section', {},
        h('h3', {}, 'Tono'),
        h('div', { class: 'tone-row' }, TONES.map((x) => h('button', {
          type: 'button', class: 'tone-opt', 'aria-pressed': String(t.tone === x.id),
          style: { '--b': x.base, '--r': x.raised, '--l': x.line },
          onclick: () => set({ tone: x.id }),
        }, h('span', { class: 'tone-swatch' }, h('i'), h('i'), h('i')), x.label)))),
      h('section', {},
        h('h3', {}, 'Fondo'),
        h('div', { class: 'bg-row' }, BACKGROUNDS.map((b) => h('button', {
          type: 'button', class: `bg-opt bg-${b.id}`, 'aria-pressed': String(t.background === b.id),
          onclick: () => set({ background: b.id }),
        }, h('span', { class: 'bg-thumb', 'aria-hidden': 'true' }), h('strong', {}, b.label), h('small', {}, b.hint)))),
        h('label', { class: 'switch' },
          h('span', {}, h('strong', {}, 'Animaciones'), h('small', {}, 'El fondo se mueve despacio y las cartas reaccionan al pasar el ratón')),
          h('input', { type: 'checkbox', role: 'switch', checked: t.motion, onchange: (e) => set({ motion: e.target.checked }) }))),
    );
  }

  drawer.append(h('div', { class: 'drawer-inner' },
    h('header', { class: 'modal-head' }, h('h2', {}, 'Personalizar'), h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')),
    body));
  render();
  document.body.append(drawer);
  drawer.showModal();
}
