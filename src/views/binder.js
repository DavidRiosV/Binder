import * as store from '../lib/store.js';
import * as photos from '../lib/photos.js';
import { imageUrl, langLabel } from '../lib/tcgdex.js';
import { pageSize, slotsOnPage, moveSlot, spreads, spreadOfPage, PAGE_SIZES, pagesForLayout } from '../lib/grid.js';
import { binderValue, formatEur } from '../lib/value.js';
import { enrich } from '../lib/enrich.js';
import { openCardSheet } from './cardSheet.js';
import { cardRow as baseCardRow } from './addTo.js';
import { h, modal, toast, confirmDialog, errorMessage } from '../ui.js';
import { go } from '../router.js';
import { openSearch } from './search.js';

export async function binderView(root, id) {
  root.append(h('p', { class: 'muted' }, 'Abriendo binder…'));
  let binder;
  let slots;
  try {
    [binder, slots] = await Promise.all([store.getBinder(id), store.listSlots(id)]);
  } catch (err) {
    root.replaceChildren(h('p', { class: 'form-msg' }, `No se pudo abrir el binder. ${errorMessage(err)}`), h('a', { href: '#/' }, 'Volver a Mis binders'));
    return;
  }

  let size = pageSize(binder);
  const look = () => ({ dimMissing: true, emptyBacks: false, missingBacks: false, ...(binder.settings ?? {}) });
  const wide = window.matchMedia('(min-width: 900px)');
  let view = 0; // índice de la vista (doble página en pantallas anchas, una página en móvil)
  let moving = null; // posición de la celda que se está moviendo

  const pageLabel = h('span', { class: 'page-label' });
  const pageValue = h('span', { class: 'page-value muted' });
  const prev = h('button', { class: 'icon-btn', 'aria-label': 'Página anterior', onclick: () => turn(-1) }, '‹');
  const next = h('button', { class: 'icon-btn', 'aria-label': 'Página siguiente', onclick: () => turn(1) }, '›');
  const banner = h('div', { class: 'move-banner', hidden: true },
    h('span', {}, 'Toca el hueco o la carta de destino.'),
    h('button', { class: 'btn btn-ghost', onclick: () => { moving = null; paint(); } }, 'Cancelar'));
  const album = h('div', { class: 'album', style: { '--cols': binder.cols, '--rows': binder.rows, '--cover': binder.cover_color } });

  root.replaceChildren(
    h('a', { class: 'back', href: '#/' }, '‹ Mis binders'),
    banner,
    h('div', { class: 'album-stage' },
      h('button', { class: 'turn-zone turn-prev', 'aria-hidden': 'true', tabIndex: -1, onclick: () => turn(-1) }),
      album,
      h('button', { class: 'turn-zone turn-next', 'aria-hidden': 'true', tabIndex: -1, onclick: () => turn(1) })),
    h('div', { class: 'pager' }, prev, h('div', { class: 'pager-info' }, pageLabel, pageValue), next,
      h('button', { class: 'btn btn-ghost', onclick: () => openPanel() }, 'Panel')));

  const onKey = (e) => {
    if (!document.body.contains(album)) { document.removeEventListener('keydown', onKey); return; }
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') turn(-1);
    if (e.key === 'ArrowRight') turn(1);
  };
  document.addEventListener('keydown', onKey);
  const onResize = () => {
    if (!document.body.contains(album)) { wide.removeEventListener('change', onResize); return; }
    view = 0;
    paint();
  };
  wide.addEventListener('change', onResize);

  // Deslizar con el dedo para pasar página en el móvil
  let touchX = null;
  album.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  album.addEventListener('touchend', (e) => {
    if (touchX == null || moving != null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 60) turn(dx < 0 ? 1 : -1);
  });

  const views = () => spreads(binder.pages, wide.matches);

  function turn(d) {
    const nv = Math.min(views().length - 1, Math.max(0, view + d));
    if (nv === view) return;
    const leaves = [...album.children].filter((c) => c.classList.contains('leaf'));
    const turning = d > 0 ? leaves[leaves.length - 1] : leaves[0];
    view = nv;
    const ghost = turning?.cloneNode(true);
    const geo = turning && { left: `${turning.offsetLeft}px`, top: `${turning.offsetTop}px`, width: `${turning.offsetWidth}px`, height: `${turning.offsetHeight}px` };
    paint();
    flip(ghost, geo, d);
  }

  // La hoja que se pasa: una copia de la página antigua que gira sobre el lomo.
  function flip(ghost, geo, d) {
    if (!ghost || !ghost.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ghost.classList.add('flipping');
    Object.assign(ghost.style, geo);
    const single = !wide.matches;
    ghost.style.transformOrigin = d > 0 || single ? 'left center' : 'right center';
    const end = single && d < 0 ? 'rotateY(90deg)' : `rotateY(${d > 0 ? -180 : 180}deg)`;
    const shade = h('div', { class: 'flip-shade' });
    ghost.append(shade);
    album.append(ghost);
    const opts = { duration: 600, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' };
    ghost.animate([{ transform: 'rotateY(0deg)' }, { transform: end }], opts);
    shade.animate([{ opacity: 0 }, { opacity: 0.4 }], opts);
    setTimeout(() => ghost.remove(), 650);
  }

  function stats() {
    const cards = slots.filter((s) => s.kind === 'card');
    const owned = cards.filter((s) => s.owned).length;
    return { total: cards.length, owned, photos: slots.length - cards.length, pct: cards.length ? Math.round((owned / cards.length) * 100) : 0 };
  }

  function coverLeaf() {
    const st = stats();
    return h('section', { class: 'leaf cover-leaf', 'aria-label': 'Portada' },
      h('div', { class: 'cover-main' },
        h('h1', {}, binder.name),
        binder.kind === 'set' ? h('p', { class: 'cover-set' }, `${binder.set_name} · ${langLabel(binder.lang)}`) : null,
        h('dl', { class: 'cover-stats' },
          h('div', {}, h('dt', {}, 'cartas'), h('dd', {}, String(st.total))),
          h('div', {}, h('dt', {}, 'tengo'), h('dd', {}, String(st.owned))),
          h('div', {}, h('dt', {}, 'páginas'), h('dd', {}, String(binder.pages)))),
        h('p', { class: 'cover-value' }, h('strong', {}, formatEur(binderValue(slots).owned)), ' en cartas que tienes'),
        h('div', { class: 'cover-progress' },
          h('div', { class: 'bar', 'aria-label': `${st.pct}% completado` }, h('span', { style: { width: `${st.pct}%` } })),
          h('span', {}, `${st.pct}% completado`))),
      h('div', { class: 'cover-actions' },
        h('button', { class: 'btn btn-primary', onclick: addCards }, 'Añadir cartas'),
        h('button', { class: 'btn', onclick: openPanel }, 'Panel'),
        h('button', { class: 'btn', onclick: addPage }, 'Añadir página'),
        h('button', { class: 'btn btn-ghost', onclick: settings }, 'Ajustes')));
  }

  function pageLeaf(p) {
    if (p == null) return h('section', { class: 'leaf blank-leaf', 'aria-hidden': 'true' });
    const cells = slotsOnPage(slots, p, size);
    return h('section', { class: `leaf sheet${moving != null ? ' is-moving' : ''}`, 'aria-label': `Página ${p + 1}` },
      h('div', { class: 'pockets' }, cells.map((slot, i) => cell(slot, p * size + i))),
      h('span', { class: 'folio' }, String(p + 1)));
  }

  function paint() {
    const all = views();
    view = Math.min(view, all.length - 1);
    const current = all[view];
    const numbers = current.filter((x) => typeof x === 'number');
    pageLabel.textContent = numbers.length
      ? `Página${numbers.length > 1 ? 's' : ''} ${numbers.map((n) => n + 1).join('–')} de ${binder.pages}`
      : 'Portada';
    const here = binderValue(slots.filter((x) => numbers.includes(Math.floor(x.position / size))));
    pageValue.textContent = numbers.length ? `Valen ${formatEur(here.owned)} · completas ${formatEur(here.complete)}` : '';
    prev.disabled = view === 0;
    next.disabled = view >= all.length - 1;
    banner.hidden = moving == null;
    album.classList.toggle('two-up', wide.matches);
    const ghosts = [...album.querySelectorAll('.flipping')];
    album.replaceChildren(...current.map((x) => (x === 'cover' ? coverLeaf() : pageLeaf(x))), ...ghosts);
  }

  function cell(slot, position) {
    const el = h('div', {
      class: `pocket${slot ? ` has-${slot.kind}` : ' empty'}${slot?.kind === 'card' && !slot.owned ? (look().dimMissing ? ' missing' : ' missing-plain') : ''}${moving === position ? ' lifted' : ''}`,
      tabIndex: 0,
      role: 'button',
      'aria-label': slot ? describe(slot) : 'Hueco vacío',
      draggable: Boolean(slot),
      onclick: () => onCell(slot, position),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCell(slot, position); } },
      ondragstart: (e) => { e.dataTransfer.setData('text/plain', String(position)); e.dataTransfer.effectAllowed = 'move'; },
      ondragover: (e) => { e.preventDefault(); el.classList.add('drop-target'); },
      ondragleave: () => el.classList.remove('drop-target'),
      ondrop: (e) => { e.preventDefault(); el.classList.remove('drop-target'); doMove(Number(e.dataTransfer.getData('text/plain')), position); },
    });
    if (!slot) el.append(look().emptyBacks ? cardBack() : h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'));
    else if (slot.kind === 'card' && !slot.owned && look().missingBacks) el.append(cardBack(slot.card_name));
    else if (slot.kind === 'card') {
      const src = imageUrl(slot.card_image, 'low');
      el.append(src
        ? h('img', { src, alt: '', loading: 'lazy', draggable: false })
        : h('div', { class: 'noimg' }, h('strong', {}, slot.card_name), h('span', {}, `#${slot.card_number}`)));
      if (slot.card_lang && slot.card_lang !== 'en' && slot.card_lang !== 'es') el.append(h('span', { class: 'lang-tag' }, slot.card_lang.toUpperCase()));
    } else {
      const img = h('img', { alt: '', draggable: false });
      photos.url(slot.photo_path).then((u) => { img.src = u; }).catch(() => {});
      el.append(img);
      if (slot.title) el.append(h('span', { class: 'photo-cap' }, slot.title));
    }
    return el;
  }

  function cardBack(label) {
    return h('div', { class: 'card-back' }, h('span', { class: 'card-back-mark', 'aria-hidden': 'true' }), label ? h('span', { class: 'card-back-label' }, label) : null);
  }

  function describe(slot) {
    if (slot.kind === 'photo') return `Foto: ${slot.title || 'sin título'}`;
    return `${slot.card_name} ${slot.card_number}, ${slot.owned ? 'la tienes' : 'te falta'}`;
  }

  async function doMove(from, to) {
    const changes = moveSlot(slots, from, to);
    moving = null;
    if (!changes.length) { paint(); return; }
    const before = slots.map((s) => ({ ...s }));
    for (const c of changes) slots.find((s) => s.id === c.id).position = c.position;
    paint();
    try {
      await store.moveSlots(changes);
    } catch (err) {
      slots = before;
      paint();
      toast(`No se pudo mover: ${errorMessage(err)}`, 'error');
    }
  }

  function onCell(slot, position) {
    if (moving != null) { doMove(moving, position); return; }
    if (!slot) return emptyMenu(position);
    if (slot.kind === 'card') {
      return openCardSheet(slot, {
        onChange: () => paint(),
        onMove: () => { moving = slot.position; paint(); },
        onRemove: () => removeSlot(slot),
      });
    }
    return slotSheet(slot);
  }

  function emptyMenu(position) {
    modal('Hueco vacío', (close) => h('div', { class: 'modal-body menu' },
      h('button', { class: 'menu-item', onclick: () => { close(); pickCard(position); } }, h('strong', {}, 'Poner una carta'), h('span', {}, 'Búscala en cualquier idioma')),
      h('button', { class: 'menu-item', onclick: () => { close(); pickPhoto(position); } }, h('strong', {}, 'Poner una foto'), h('span', {}, 'Una carta firmada, gradeada, un sobre…'))));
  }

  function cardRow(card, position) {
    return { ...baseCardRow(card, true), binder_id: binder.id, position };
  }

  async function insertCard(row) {
    const slot = await store.insertSlot(row);
    slots.push(slot);
    startEnrich([slot]);
    return slot;
  }

  async function removeSlot(slot) {
    try {
      await store.deleteSlot(slot.id);
      if (slot.kind === 'photo') await photos.remove(slot.photo_path);
      slots = slots.filter((s) => s.id !== slot.id);
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  function pickCard(position) {
    openSearch({
      title: `Carta para la página ${Math.floor(position / size) + 1}`,
      onPick: async (card) => {
        try {
          await insertCard(cardRow(card, position));
          paint();
        } catch (err) { toast(errorMessage(err), 'error'); }
      },
    });
  }

  function nextEmpty() {
    const used = new Set(slots.map((s) => s.position));
    for (let p = 0; ; p++) if (!used.has(p)) return p;
  }

  function addCards() {
    openSearch({
      title: `Añadir cartas a ${binder.name}`,
      onPick: async (card) => {
        const position = nextEmpty();
        try {
          if (position >= binder.pages * size) binder = await store.updateBinder(binder.id, { pages: binder.pages + 1 });
          await insertCard(cardRow(card, position));
          const p = Math.floor(position / size);
          view = spreadOfPage(p, wide.matches);
          paint();
          toast(`${card.name} añadida en la página ${p + 1}.`);
        } catch (err) { toast(errorMessage(err), 'error'); }
        return false;
      },
    });
  }

  function pickPhoto(position) {
    modal('Poner una foto', (close) => {
      const file = h('input', { type: 'file', accept: 'image/*', required: true });
      const caption = h('input', { maxLength: 80, placeholder: 'Ej. Charizard firmado' });
      const msg = h('p', { class: 'form-msg', role: 'alert' });
      const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Subir foto');
      return h('form', {
        class: 'modal-body form',
        onsubmit: async (e) => {
          e.preventDefault();
          const f = file.files[0];
          if (!f) return;
          submit.disabled = true;
          submit.textContent = 'Subiendo…';
          try {
            const path = await photos.upload(await photos.resize(f));
            slots.push(await store.insertSlot({ binder_id: binder.id, position, kind: 'photo', photo_path: path, title: caption.value.trim() || null }));
            close();
            paint();
          } catch (err) {
            msg.textContent = `No se pudo subir la foto: ${errorMessage(err)}`;
            submit.disabled = false;
            submit.textContent = 'Subir foto';
          }
        },
      }, h('label', {}, 'Foto', file), h('label', {}, 'Título (opcional)', caption), msg,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Cancelar'), submit));
    });
  }

  function slotSheet(slot) {
    modal(slot.title || 'Foto', (close) => {
      const img = h('img', { alt: slot.title || '' });
      photos.url(slot.photo_path).then((u) => { img.src = u; });
      return h('div', { class: 'modal-body detail' },
        h('div', { class: 'detail-img' }, img),
        h('div', { class: 'detail-info' },
          h('p', {}, slot.title || 'Foto sin título'),
          h('div', { class: 'actions stack' },
            h('button', { class: 'btn', onclick: () => { close(); moving = slot.position; paint(); } }, 'Mover a otro hueco'),
            h('button', { class: 'btn btn-danger', onclick: () => { close(); removeSlot(slot); } }, 'Quitar del binder'))));
    }, { wide: true });
  }

  // --- Panel del binder: valor, progreso, distribución y aspecto ---
  function openPanel() {
    const drawer = h('dialog', { class: 'drawer panel-drawer' });
    const close = () => { drawer.close(); drawer.remove(); };
    drawer.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    drawer.addEventListener('click', (e) => { if (e.target === drawer) close(); });
    const body = h('div', { class: 'panel-body' });
    const render = () => {
      const v = binderValue(slots);
      const st = stats();
      const here = binderValue(slots.filter((x) => visiblePages().includes(Math.floor(x.position / size))));
      const lk = look();
      const toggle = (key, label, hint) => h('label', { class: 'switch' },
        h('span', {}, h('strong', {}, label), hint ? h('small', {}, hint) : null),
        h('input', { type: 'checkbox', role: 'switch', checked: lk[key], onchange: (e) => saveSettings({ [key]: e.target.checked }).then(render) }));
      body.replaceChildren(
        h('section', {},
          h('h3', {}, 'Valor del binder'),
          h('p', { class: 'price-big' }, formatEur(v.owned)),
          h('p', { class: 'muted' }, `Lo que tienes, con la tendencia de Cardmarket. Completo valdría ${formatEur(v.complete)}.`),
          h('p', { class: 'muted' }, `${v.priced} de ${v.cards} cartas con precio.${v.priced < v.cards ? ' Las demás aún se están consultando o no tienen precio.' : ''}`),
          h('div', { class: 'value-here' }, h('span', {}, 'Páginas abiertas'), h('strong', {}, `${formatEur(here.owned)} de ${formatEur(here.complete)}`))),
        h('section', {},
          h('h3', {}, 'Progreso'),
          h('div', { class: 'progress-row' }, h('span', {}, `${st.owned} de ${st.total} cartas`), h('strong', {}, `${st.pct}%`)),
          h('div', { class: 'bar' }, h('span', { style: { width: `${st.pct}%` } })),
          h('div', { class: 'actions' },
            h('button', { class: 'btn', onclick: () => markAll(true).then(render) }, 'Marcar todas como que las tengo'),
            h('button', { class: 'btn btn-ghost', onclick: () => markAll(false).then(render) }, 'Marcar todas como que me faltan'))),
        h('section', {},
          h('h3', {}, 'Distribución'),
          h('div', { class: 'layout-grid' }, PAGE_SIZES.map((ps) => h('button', {
            class: 'chip', type: 'button', 'aria-pressed': String(ps.rows === binder.rows && ps.cols === binder.cols),
            onclick: () => changeLayout(ps).then(render),
          }, `${ps.cols}×${ps.rows}`))),
          h('p', { class: 'muted' }, `${size} cartas por página · ${binder.pages} páginas`)),
        h('section', {},
          h('h3', {}, 'Aspecto'),
          toggle('dimMissing', 'Cartas que faltan en blanco y negro'),
          toggle('missingBacks', 'Cartas que faltan como reverso', 'Tapa la carta con un reverso y su nombre'),
          toggle('emptyBacks', 'Huecos vacíos como reverso')),
      );
    };
    drawer.append(h('div', { class: 'drawer-inner' },
      h('header', { class: 'modal-head' }, h('h2', {}, binder.name), h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')),
      body));
    render();
    document.body.append(drawer);
    drawer.showModal();
  }

  async function saveSettings(patch) {
    try {
      binder = await store.updateBinder(binder.id, { settings: { ...look(), ...patch } });
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function markAll(owned) {
    const label = owned ? 'que las tienes todas' : 'que te faltan todas';
    if (!(await confirmDialog(`Se marcarán las ${stats().total} cartas de este binder como ${label}.`, 'Marcar'))) return;
    try {
      const changed = await store.setOwnedForBinder(binder.id, owned);
      const byId = new Map(changed.map((x) => [x.id, x]));
      slots = slots.map((x) => byId.get(x.id) ?? x);
      paint();
      toast(`${changed.length} cartas actualizadas.`);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function changeLayout({ rows, cols }) {
    if (rows === binder.rows && cols === binder.cols) return;
    try {
      binder = await store.updateBinder(binder.id, { rows, cols, pages: pagesForLayout(slots, binder, rows, cols) });
      size = pageSize(binder);
      album.style.setProperty('--rows', rows);
      album.style.setProperty('--cols', cols);
      view = 0;
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  function visiblePages() {
    return views()[Math.min(view, views().length - 1)].filter((x) => typeof x === 'number');
  }

  // Datos de las cartas (expansión, año, precio…) en segundo plano
  let repaintTimer = null;
  function startEnrich(list) {
    enrich(list, () => {
      if (!document.body.contains(album)) return;
      clearTimeout(repaintTimer);
      repaintTimer = setTimeout(() => { if (!document.querySelector('dialog[open]') && !album.querySelector('.flipping')) paint(); }, 400);
    });
  }

  async function addPage() {
    try {
      binder = await store.updateBinder(binder.id, { pages: binder.pages + 1 });
      view = spreadOfPage(binder.pages - 1, wide.matches);
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  function settings() {
    modal('Ajustes del binder', (close) => {
      const name = h('input', { value: binder.name, maxLength: 80, required: true });
      return h('form', {
        class: 'modal-body form',
        onsubmit: async (e) => {
          e.preventDefault();
          try {
            binder = await store.updateBinder(binder.id, { name: name.value.trim() });
            paint();
            close();
          } catch (err) { toast(errorMessage(err), 'error'); }
        },
      },
      h('label', {}, 'Nombre', name),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Guardar')),
      h('hr'),
      h('button', {
        class: 'btn btn-danger', type: 'button',
        onclick: async () => {
          if (!(await confirmDialog(`Se borrará «${binder.name}» con todas sus celdas. No se puede deshacer.`, 'Borrar binder'))) return;
          try {
            for (const s of slots.filter((x) => x.kind === 'photo')) await photos.remove(s.photo_path);
            await store.deleteBinder(binder.id);
            close();
            toast('Binder borrado.');
            go('/');
          } catch (err) { toast(errorMessage(err), 'error'); }
        },
      }, 'Borrar binder'));
    });
  }

  paint();
  startEnrich(slots);
}
