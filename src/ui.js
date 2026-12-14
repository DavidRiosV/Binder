// Utilidades de interfaz: crear elementos, avisos y ventanas.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, String(val));
        else el.style[prop] = val;
      }
    }
    else if (k === 'dataset' && typeof v === 'object') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function toast(msg, kind = 'info') {
  let host = document.querySelector('.toasts');
  if (!host) document.body.append((host = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' })));
  const t = h('div', { class: `toast toast-${kind}` }, msg);
  host.append(t);
  setTimeout(() => t.remove(), 4000);
}

/** Abre una ventana modal. `build(close)` devuelve el contenido. Devuelve una promesa que se resuelve al cerrar. */
export function modal(title, build, { wide = false, cls = '' } = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: `modal${wide ? ' modal-wide' : ''}${cls ? ` ${cls}` : ''}` });
    const close = (value) => { dlg.close(); dlg.remove(); resolve(value); };
    dlg.append(
      h('header', { class: 'modal-head' },
        h('h2', {}, title),
        h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: () => close(undefined) }, '✕')),
      build(close),
    );
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(undefined); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function confirmDialog(text, okLabel) {
  return modal('¿Seguro?', (close) => h('div', { class: 'modal-body' },
    h('p', {}, text),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => close(false) }, 'Cancelar'),
      h('button', { class: 'btn btn-danger', onclick: () => close(true) }, okLabel))));
}

export function errorMessage(err) {
  const m = String(err?.message ?? err);
  if (/fetch|network|Failed/i.test(m)) return 'No hay conexión con el servidor. Revisa tu conexión y vuelve a intentarlo.';
  return m;
}
