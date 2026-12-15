import * as store from '../lib/store.js';
import * as photos from '../lib/photos.js';
import { langLabel } from '../lib/tcgdex.js';
import { pageSize, slotsOnPage, moveSlot, spreads, spreadOfPage, PAGE_SIZES, pagesForLayout, openGap, movePage, deletePage } from '../lib/grid.js';
import { binderValue, formatEur } from '../lib/value.js';
import { enrich } from '../lib/enrich.js';
import { openCardSheet } from './cardSheet.js';
import { cardRow as baseCardRow } from './addTo.js';
import { h, modal, toast, confirmDialog, errorMessage } from '../ui.js';
import { go } from '../router.js';
import { openCardPicker } from './cardPicker.js';
import { slotFace } from './cardFace.js';
import { icon } from './icons.js';
import { latinName } from '../lib/latinName.js';
import { coverPicker, applyCover } from './cover.js';

// Diseños de reverso para huecos vacíos y cartas que faltan
const SLEEVES = [
  { key: 'classic', label: 'Clásico' },
  { key: 'mimikyu', label: 'Funda Mimikyu', src: `${import.meta.env.BASE_URL}sleeves/mimikyu.png` },
];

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
  const look = () => ({ dimMissing: true, emptyBacks: false, missingBacks: false, colorIds: [], ...(binder.settings ?? {}) });
  // Cartas que te faltan pero quieres ver en color (por carta, guardado en los ajustes del binder)
  const inColor = (slot) => (look().colorIds ?? []).includes(slot.id);
  const shown = (slot) => slot.owned || inColor(slot);
  const wide = window.matchMedia('(min-width: 900px)');
  let view = 0; // índice de la vista (doble página en pantallas anchas, una página en móvil)
  let moving = null; // posición de la celda que se está moviendo
  let activeEmpty = null; // hueco vacío con sus acciones abiertas

  const pageLabel = h('span', { class: 'page-label' });
  const pageValue = h('span', { class: 'page-value muted' });
  const prev = h('button', { class: 'icon-btn', 'aria-label': 'Página anterior', onclick: () => turn(-1) }, '‹');
  const next = h('button', { class: 'icon-btn', 'aria-label': 'Página siguiente', onclick: () => turn(1) }, '›');
  const banner = h('div', { class: 'move-banner', hidden: true },
    h('span', {}, 'Toca el hueco o la carta de destino.'),
    h('button', { class: 'btn btn-ghost', onclick: () => { moving = null; paint(); } }, 'Cancelar'));
  const album = h('div', { class: 'album', style: { '--cols': binder.cols, '--rows': binder.rows, '--cover': binder.cover_color } });

  // Pestaña «Ajustes» pegada al borde derecho: abre el panel acoplado a la derecha del álbum
  const settingsTab = h('button', { class: 'settings-tab', type: 'button', 'aria-expanded': 'false', onclick: () => togglePanel() },
    icon('gear'), h('span', {}, 'Ajustes'));
  const view_ = h('div', { class: 'binder-view' },
    banner,
    h('div', { class: 'album-stage' },
      h('button', { class: 'turn-zone turn-prev', 'aria-hidden': 'true', tabIndex: -1, onclick: () => turn(-1) }),
      album,
      h('button', { class: 'turn-zone turn-next', 'aria-hidden': 'true', tabIndex: -1, onclick: () => turn(1) })),
  );
  root.replaceChildren(view_);
  // La pestaña y el panel van en <body> para quedar pegados al borde de la ventana
  // (dentro de la página, la animación de entrada los desplazaba). Se quitan al salir del binder.
  document.querySelectorAll('.settings-tab, .side-panel').forEach((x) => x.remove());
  document.body.append(settingsTab);
  const leave = () => {
    if (document.body.contains(album)) return;
    settingsTab.remove(); panelEl?.remove(); panelEl = null;
    document.body.classList.remove('binder-panel-open');
    window.removeEventListener('hashchange', onHash);
  };
  const onHash = () => setTimeout(leave);
  window.addEventListener('hashchange', onHash);

  const onKey = (e) => {
    if (!document.body.contains(album)) { document.removeEventListener('keydown', onKey); return; }
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') turn(-1);
    if (e.key === 'ArrowRight') turn(1);
    if (e.key === 'Escape' && activeEmpty != null) { activeEmpty = null; paint(); }
  };
  document.addEventListener('keydown', onKey);
  const onDocClick = (e) => {
    if (!document.body.contains(album)) { document.removeEventListener('click', onDocClick); return; }
    if (activeEmpty == null || e.target.closest?.('.pocket') || !e.target.isConnected) return;
    activeEmpty = null;
    paint();
  };
  document.addEventListener('click', onDocClick);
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

  let flipping = false;

  function turn(d) {
    activeEmpty = null;
    const nv = Math.min(views().length - 1, Math.max(0, view + d));
    if (nv === view || flipping) return;
    const before = leafSnapshots();
    view = nv;
    paint();
    flip(before, leafSnapshots(), d);
  }

  /** Copia de cada hoja visible con su posición dentro del álbum. */
  function leafSnapshots() {
    return [...album.children].filter((c) => c.classList.contains('leaf')).map((leaf) => {
      const el = leaf.cloneNode(true);
      const cs = getComputedStyle(leaf);
      el.style.borderRadius = cs.borderRadius;
      el.style.boxShadow = cs.boxShadow;
      return { el,
      geo: { left: `${leaf.offsetLeft}px`, top: `${leaf.offsetTop}px`, width: `${leaf.offsetWidth}px`, height: `${leaf.offsetHeight}px` } };
    });
  }

  // Pasar página como en un álbum de verdad: la hoja tiene dos caras (la página que se va y la que llega)
  // y gira sobre el lomo, mientras la página de debajo sigue a la vista hasta que la hoja la tapa.
  function flip(before, after, d) {
    if (!album.animate || !before.length || !after.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const two = wide.matches && before.length === 2 && after.length === 2;
    const layer = (snap, cls) => {
      const el = snap.el;
      el.classList.add(cls);
      Object.assign(el.style, snap.geo);
      return el;
    };
    let under; let leaf; let from; let to; let origin;
    if (two) {
      // adelante: gira la hoja derecha hacia la izquierda; atrás: la izquierda hacia la derecha
      const i = d > 0 ? 1 : 0;
      under = layer(before[1 - i], 'flip-under');
      const front = before[i].el; const back = after[1 - i].el;
      leaf = h('div', { class: 'flip-leaf' }, h('div', { class: 'flip-face flip-front' }, front, h('div', { class: 'flip-shade' })),
        h('div', { class: 'flip-face flip-back' }, back, h('div', { class: 'flip-shade' })));
      Object.assign(leaf.style, before[i].geo);
      origin = d > 0 ? 'left center' : 'right center';
      from = 0; to = d > 0 ? -180 : 180;
    } else {
      // una sola página: la antigua se levanta hacia la izquierda, o la nueva llega desde la izquierda
      under = d > 0 ? null : layer(before[0], 'flip-under');
      const face = d > 0 ? before[0].el : after[0].el;
      leaf = h('div', { class: 'flip-leaf' }, h('div', { class: 'flip-face flip-front' }, face, h('div', { class: 'flip-shade' })));
      Object.assign(leaf.style, (d > 0 ? before : after)[0].geo);
      origin = 'left center';
      [from, to] = d > 0 ? [0, -180] : [-180, 0];
    }
    leaf.style.transformOrigin = origin;
    if (under) album.append(under);
    album.append(leaf);
    flipping = true;
    const opts = { duration: 760, easing: 'cubic-bezier(.33,.0,.25,1)', fill: 'forwards' };
    const anim = leaf.animate([
      { transform: `rotateY(${from}deg)` },
      { transform: `rotateY(${(from + to) / 2}deg) translateZ(18px)`, offset: 0.5 },
      { transform: `rotateY(${to}deg)` },
    ], opts);
    const [fs, bs] = leaf.querySelectorAll('.flip-shade');
    fs?.animate([{ opacity: 0 }, { opacity: 0.45 }], opts);
    bs?.animate([{ opacity: 0.45 }, { opacity: 0 }], opts);
    const done = () => { leaf.remove(); under?.remove(); flipping = false; };
    anim.finished.then(done, done);
    setTimeout(done, 1200);
  }

  function stats() {
    const cards = slots.filter((s) => s.kind === 'card');
    const owned = cards.filter((s) => s.owned).length;
    return { total: cards.length, owned, photos: slots.length - cards.length, pct: cards.length ? Math.round((owned / cards.length) * 100) : 0 };
  }

  function coverLeaf() {
    const st = stats();
    const leaf = h('section', { class: 'leaf cover-leaf', 'aria-label': 'Portada' },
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
          h('span', {}, `${st.pct}% completado`))));
    applyCover(leaf, binder);
    return leaf;
  }

  function pageLeaf(p) {
    if (p == null) return h('section', { class: 'leaf blank-leaf', 'aria-hidden': 'true' });
    const cells = slotsOnPage(slots, p, size);
    return h('section', { class: `leaf sheet${moving != null ? ' is-moving' : ''}`, 'aria-label': `Página ${p + 1}` },
      h('div', { class: 'pockets' }, cells.map((slot, i) => cell(slot, p * size + i))),
      moving == null ? pageTools(p) : null,
      h('span', { class: 'folio' }, String(p + 1)));
  }

  // Mover la página entera o borrarla (abajo, al pasar el ratón por la página)
  function pageTools(p) {
    const btn = (ico, label, fn, cls = '', disabled = false) => h('button', {
      type: 'button', class: `page-tool ${cls}`.trim(), title: label, 'aria-label': label, disabled,
      onclick: (e) => { e.stopPropagation(); fn(); },
    }, icon(ico));
    return h('div', { class: 'page-tools' },
      btn('chevronLeft', 'Mover la página hacia atrás', () => shiftPage(p, p - 1), '', p === 0),
      btn('chevron', 'Mover la página hacia delante', () => shiftPage(p, p + 1), '', p >= binder.pages - 1),
      btn('trash', 'Borrar la página', () => removePage(p), 'is-danger'));
  }

  async function shiftPage(from, to) {
    const changes = movePage(slots, from, to, size);
    const before = slots.map((x) => ({ ...x }));
    for (const c of changes) slots.find((x) => x.id === c.id).position = c.position;
    view = spreadOfPage(to, wide.matches);
    paint();
    try { await store.moveSlots(changes); toast(`Página ${from + 1} movida a la posición ${to + 1}.`); }
    catch (err) { slots = before; paint(); toast(errorMessage(err), 'error'); }
  }

  async function removePage(p) {
    const { removed, changes } = deletePage(slots, p, size);
    const n = removed.filter((x) => x.kind === 'card').length;
    const text = removed.length
      ? `Se borrará la página ${p + 1} con ${removed.length === 1 ? 'su celda' : `sus ${removed.length} celdas`}${n ? ` (${n} carta${n === 1 ? '' : 's'})` : ''}. No se puede deshacer.`
      : `Se borrará la página ${p + 1}, que está vacía.`;
    if (!(await confirmDialog(text, 'Borrar página'))) return;
    try {
      await store.deleteSlots(removed.map((x) => x.id));
      for (const x of removed) if (x.kind === 'photo') await photos.remove(x.photo_path).catch(() => {});
      slots = slots.filter((x) => !removed.includes(x));
      for (const c of changes) slots.find((x) => x.id === c.id).position = c.position;
      await store.moveSlots(changes);
      binder = await store.updateBinder(binder.id, { pages: Math.max(1, binder.pages - 1) });
      paint();
      toast(`Página ${p + 1} borrada.`);
    } catch (err) { toast(errorMessage(err), 'error'); }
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
    const ghosts = [...album.querySelectorAll('.flip-leaf, .flip-under')];
    album.replaceChildren(...current.map((x) => (x === 'cover' ? coverLeaf() : pageLeaf(x))), ...ghosts);
  }

  function cell(slot, position) {
    const el = h('div', {
      class: `pocket${slot ? ` has-${slot.kind}` : ' empty'}${slot?.kind === 'card' && !shown(slot) ? (look().dimMissing ? ' missing' : ' missing-plain') : ''}${moving === position ? ' lifted' : ''}`,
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
    if (!slot) {
      // Las opciones del hueco se ven al pasar el ratón (o al tocarlo en el móvil)
      el.append(look().emptyBacks ? cardBack() : h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'));
      if (moving == null) el.append(slotActions(position));
      if (activeEmpty === position && moving == null) el.classList.add('is-active');
    }
    else if (slot.kind === 'card' && !shown(slot) && look().missingBacks) { el.append(cardBack(latinName(slot.card_name))); if (moving == null) el.append(cardTools(slot)); }
    else if (slot.kind === 'card') {
      const face = slotFace(slot);
      face.draggable = false;
      el.append(face);
      if (slot.card_lang && slot.card_lang !== 'en' && slot.card_lang !== 'es') el.append(h('span', { class: 'lang-tag' }, slot.card_lang.toUpperCase()));
      if (look().showPrices && slot.price_eur != null) el.append(h('span', { class: 'price-tag' }, formatEur(slot.price_eur)));
      if (moving == null) el.append(cardTools(slot));
    } else {
      const img = h('img', { alt: '', draggable: false });
      photos.url(slot.photo_path).then((u) => { img.src = u; }).catch(() => {});
      el.append(img);
      if (slot.title) el.append(h('span', { class: 'photo-cap' }, slot.title));
    }
    return el;
  }

  // Botones que aparecen abajo a la derecha al pasar el ratón por una carta: verla en color, la tengo, quitarla.
  // Para moverla basta con arrastrarla o usar «Mover de hueco» en su ficha.
  function cardTools(slot) {
    const tool = (name, label, action, on = false, cls = '') => h('button', {
      type: 'button', class: `card-tool${on ? ' is-on' : ''} ${cls}`.trim(), title: label, 'aria-label': label, draggable: false,
      onclick: (e) => { e.stopPropagation(); action(); },
      onkeydown: (e) => e.stopPropagation(),
    }, icon(name));
    return h('div', { class: 'card-tools' },
      slot.owned ? null : tool(inColor(slot) ? 'eye' : 'eyeOff', inColor(slot) ? 'Se ve en color aunque te falte. Pulsa para verla en gris' : 'Verla en color aunque te falte', () => toggleColor(slot), inColor(slot)),
      tool('check', slot.owned ? 'La tienes. Pulsa para marcar que te falta' : 'Marcar que la tienes', () => toggleOwned(slot), slot.owned),
      tool('trash', 'Quitar del binder', async () => { if (await confirmDialog(`Se quitará ${latinName(slot.card_name)} de este binder.`, 'Quitar')) removeSlot(slot); }, false, 'is-danger'));
  }

  async function toggleColor(slot) {
    const ids = new Set(look().colorIds ?? []);
    if (ids.has(slot.id)) ids.delete(slot.id); else ids.add(slot.id);
    await saveSettings({ colorIds: [...ids] });
  }

  async function addToWishlist(slot) {
    try {
      const fields = ['card_id', 'card_lang', 'card_name', 'card_number', 'card_image', 'set_id', 'set_name', 'year', 'rarity', 'category', 'types', 'illustrator', 'dex_ids', 'price_eur', 'price_updated_at', 'details_at'];
      await store.addCardsToWishlist([{ kind: 'card', ...Object.fromEntries(fields.filter((f) => slot[f] !== undefined).map((f) => [f, slot[f]])) }]);
      toast(`${latinName(slot.card_name)} añadida a tu lista de deseados.`);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function toggleOwned(slot) {
    const patch = { owned: !slot.owned };
    if (!slot.owned && !slot.acquired_at) patch.acquired_at = new Date().toISOString().slice(0, 10);
    try {
      Object.assign(slot, await store.updateSlot(slot.id, patch));
      paint();
      toast(`${latinName(slot.card_name)}: ${slot.owned ? 'la tienes' : 'te falta'}.`);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  function cardBack(label) {
    const sleeve = SLEEVES.find((x) => x.key === look().backStyle && x.src);
    if (sleeve) {
      return h('div', { class: 'card-back card-back-sleeve', style: { '--sleeve': `url("${sleeve.src}")` } },
        label ? h('span', { class: 'card-back-label' }, label) : null);
    }
    return h('div', { class: 'card-back' }, h('span', { class: 'card-back-mark', 'aria-hidden': 'true' }), label ? h('span', { class: 'card-back-label' }, label) : null);
  }

  function describe(slot) {
    if (slot.kind === 'photo') return `Foto: ${slot.title || 'sin título'}`;
    return `${latinName(slot.card_name)} ${slot.card_number}, ${slot.owned ? 'la tienes' : 'te falta'}`;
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
    if (slot && activeEmpty != null) { activeEmpty = null; paint(); }
    if (!slot) {
      if (activeEmpty === position) return;
      activeEmpty = position;
      paint();
      album.querySelector('.pocket.is-active .slot-act')?.focus();
      return;
    }
    if (slot.kind === 'card') {
      // Se puede pasar por todas las cartas del binder, en orden
      const list = slots.filter((x) => x.kind === 'card').sort((a, b) => a.position - b.position);
      return openCardSheet(slot, {
        list,
        onChange: () => paint(),
        binderName: binder.name,
        optionsFor: (s) => ({
          onAddWishlist: () => addToWishlist(s),
          onMove: () => { moving = s.position; paint(); },
          onRemove: () => removeSlot(s),
          inColor: inColor(s),
          onToggleColor: () => toggleColor(s),
        }),
      });
    }
    return slotSheet(slot);
  }

  // Acciones dentro del propio hueco vacío, como en un álbum de verdad
  function slotActions(position) {
    const act = (icon, label, fn, cls = '') => h('button', {
      type: 'button', class: `slot-act ${cls}`, title: label,
      onclick: (e) => { e.stopPropagation(); activeEmpty = null; fn(); },
    }, h('span', { class: 'slot-act-icon', 'aria-hidden': 'true' }, icon), h('span', { class: 'slot-act-label' }, label));
    return h('div', { class: 'slot-actions', onclick: (e) => e.stopPropagation() },
      act('＋', 'Añadir carta', () => pickCard(position)),
      act('▣', 'Subir foto', () => pickPhoto(position)),
      act('🔗', 'Imagen por enlace', () => pickLink(position)),
      h('button', {
        type: 'button', class: 'slot-insert', title: 'Insertar un hueco aquí', 'aria-label': 'Insertar un hueco después de este',
        onclick: (e) => { e.stopPropagation(); activeEmpty = null; insertGap(position); },
      }, '+'));
  }

  async function insertGap(position) {
    const changes = openGap(slots, position);
    if (!changes.length) { paint(); return; }
    const before = slots.map((x) => ({ ...x }));
    for (const c of changes) slots.find((x) => x.id === c.id).position = c.position;
    try {
      const maxPos = Math.max(...slots.map((x) => x.position));
      if (maxPos >= binder.pages * size) binder = await store.updateBinder(binder.id, { pages: Math.floor(maxPos / size) + 1 });
      paint();
      await store.moveSlots(changes);
    } catch (err) { slots = before; paint(); toast(errorMessage(err), 'error'); }
  }

  function pickLink(position) {
    modal('Imagen desde un enlace', (close) => {
      const url = h('input', { type: 'url', required: true, placeholder: 'https://…/mi-carta.jpg' });
      const caption = h('input', { maxLength: 80, placeholder: 'Ej. Pikachu ilustrador' });
      const preview = h('div', { class: 'link-preview' });
      const msg = h('p', { class: 'form-msg', role: 'alert' });
      url.addEventListener('input', () => {
        const v = url.value.trim();
        preview.replaceChildren(/^https?:\/\//.test(v) ? h('img', { src: v, alt: 'Vista previa', onerror: () => { msg.textContent = 'No se puede cargar esa imagen. Comprueba el enlace.'; } }) : '');
        msg.textContent = '';
      });
      return h('form', {
        class: 'modal-body form',
        onsubmit: async (e) => {
          e.preventDefault();
          const v = url.value.trim();
          if (!/^https?:\/\//.test(v)) { msg.textContent = 'El enlace tiene que empezar por http:// o https://'; return; }
          try {
            slots.push(await store.insertSlot({ binder_id: binder.id, position, kind: 'photo', photo_path: v, title: caption.value.trim() || null }));
            close();
            paint();
          } catch (err) { msg.textContent = errorMessage(err); }
        },
      }, h('label', {}, 'Enlace de la imagen', url), preview, h('label', {}, 'Título (opcional)', caption), msg,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => close() }, 'Cancelar'), h('button', { class: 'btn btn-primary', type: 'submit' }, 'Poner imagen')));
    });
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
    openCardPicker({
      title: `Carta para el hueco ${(position % size) + 1} de la página ${Math.floor(position / size) + 1}`,
      single: true,
      initial: { lang: binder.lang || undefined },
      onAdd: async ([card], { owned }) => {
        await insertCard({ ...baseCardRow(card, owned), binder_id: binder.id, position });
        paint();
      },
    });
  }

  function addCards() {
    openCardPicker({
      title: `Añadir cartas a ${binder.name}`,
      currentPageOption: true,
      onAddCollection: async (cards) => {
        await store.addCardsToCollection(cards.map((c) => baseCardRow(c, true)));
        toast(cards.length === 1 ? `${latinName(cards[0].name)} añadida a tu colección (sin binder).` : `${cards.length} cartas añadidas a tu colección (sin binder).`);
      },
      onAdd: async (cards, { owned, currentPage }) => {
        const pages = visiblePages();
        const start = currentPage && pages.length ? pages[0] * size : 0;
        const res = await store.addCardsToBinder(binder, cards.map((c) => baseCardRow(c, owned)), start);
        binder = res.binder;
        slots.push(...res.slots);
        startEnrich(res.slots);
        const first = Math.min(...res.slots.map((x) => x.position));
        view = spreadOfPage(Math.floor(first / size), wide.matches);
        paint();
        toast(cards.length === 1 ? `${latinName(cards[0].name)} añadida en la página ${Math.floor(first / size) + 1}.` : `${cards.length} cartas añadidas desde la página ${Math.floor(first / size) + 1}.`);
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

  // --- Panel del binder: menú por grupos con filas que se despliegan en el sitio ---
  const panelOpen = new Set();
  let panelEl = null;
  function togglePanel(force) {
    const open = force ?? !panelEl;
    if (!open) {
      panelEl?.remove();
      panelEl = null;
      document.body.classList.remove('binder-panel-open');
      settingsTab.setAttribute('aria-expanded', 'false');
      return;
    }
    if (panelEl) return;
    const close = () => togglePanel(false);
    const body = h('div', { class: 'panel-body' });
    const render = () => {
      const v = binderValue(slots);
      const st = stats();
      const here = binderValue(slots.filter((x) => visiblePages().includes(Math.floor(x.position / size))));
      const lk = look();
      const colorCount = slots.filter((x) => x.kind === 'card' && !x.owned && inColor(x)).length;
      const toggle = (key, label, hint) => h('label', { class: 'switch prow-switch' },
        h('span', {}, h('strong', {}, label), hint ? h('small', {}, hint) : null),
        h('input', { type: 'checkbox', role: 'switch', checked: lk[key], onchange: (e) => saveSettings({ [key]: e.target.checked }).then(render) }));
      // Una fila del menú: icono, nombre, valor a la derecha y flecha; al pulsarla se abre debajo su contenido
      const row = (key, ico, label, value, content, action) => {
        const open = panelOpen.has(key);
        const head = h('button', {
          type: 'button', class: 'prow', 'aria-expanded': content ? String(open) : null,
          onclick: () => {
            if (action) { action(); return; }
            if (open) panelOpen.delete(key); else panelOpen.add(key);
            render();
          },
        }, icon(ico), h('span', { class: 'prow-label' }, label), value != null ? h('span', { class: 'prow-value' }, value) : null, icon('chevron', 'prow-chev'));
        return h('div', { class: `prow-wrap${open ? ' is-open' : ''}` }, head, open && content ? h('div', { class: 'prow-body' }, content) : null);
      };
      const group = (title, ...rows) => h('section', { class: 'pgroup' }, h('h3', { class: 'pgroup-title' }, title), ...rows);
      const backsOn = [lk.emptyBacks, lk.missingBacks].filter(Boolean).length;

      body.replaceChildren(
        group('Resumen',
          row('value', 'coins', 'Valor del binder', formatEur(v.owned), [
            h('p', { class: 'price-big' }, formatEur(v.owned)),
            h('p', { class: 'muted' }, `Lo que tienes, con la tendencia de Cardmarket. Completo valdría ${formatEur(v.complete)}.`),
            h('p', { class: 'muted' }, `${v.priced} de ${v.cards} cartas con precio.${v.priced < v.cards ? ' Las demás aún se están consultando o no tienen precio.' : ''}`),
            h('div', { class: 'value-here' }, h('span', {}, 'Páginas abiertas'), h('strong', {}, `${formatEur(here.owned)} de ${formatEur(here.complete)}`))]),
          row('progress', 'progress', 'Progreso', `${st.owned}/${st.total}`, [
            h('div', { class: 'progress-row' }, h('span', {}, `${st.owned} de ${st.total} cartas`), h('strong', {}, `${st.pct}%`)),
            h('div', { class: 'bar' }, h('span', { style: { width: `${st.pct}%` } })),
            h('div', { class: 'actions' },
              h('button', { class: 'btn btn-sm', onclick: () => markAll(true).then(render) }, 'Marcar todas como que las tengo'),
              h('button', { class: 'btn btn-sm btn-ghost', onclick: () => markAll(false).then(render) }, 'Marcar todas como que me faltan'))])),
        group('Diseño',
          row('grid', 'grid', 'Tamaño de cuadrícula', `${binder.cols}×${binder.rows}`, [
            h('div', { class: 'layout-grid' }, PAGE_SIZES.map((ps) => h('button', {
              class: 'chip', type: 'button', 'aria-pressed': String(ps.rows === binder.rows && ps.cols === binder.cols),
              onclick: () => changeLayout(ps).then(render),
            }, `${ps.cols}×${ps.rows}`))),
            h('p', { class: 'muted' }, `${size} cartas por página`)]),
          row('backs', 'back', 'Reversos', backsOn ? `${backsOn} de 2` : 'No', [
            toggle('emptyBacks', 'Huecos vacíos como reverso'),
            toggle('missingBacks', 'Cartas que faltan como reverso', 'Tapa la carta con un reverso y su nombre'),
            h('span', { class: 'field-label' }, 'Diseño del reverso'),
            h('div', { class: 'back-styles' }, SLEEVES.map((sl) => h('button', {
              type: 'button', class: 'back-style', 'aria-pressed': String((lk.backStyle ?? 'classic') === sl.key), title: sl.label,
              onclick: () => saveSettings({ backStyle: sl.key }).then(render),
            }, sl.src ? h('img', { src: sl.src, alt: '' }) : h('span', { class: 'back-style-classic' }), h('span', {}, sl.label))))]),
          row('visibility', 'eye', 'Visibilidad', lk.dimMissing ? (colorCount ? `${colorCount} en color` : 'En gris') : 'Todo en color', [
            toggle('dimMissing', 'Cartas que faltan en blanco y negro'),
            h('p', { class: 'muted' }, 'Pasa el ratón por una carta y pulsa el ojo para verla en color aunque te falte.'),
            colorCount ? h('div', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => saveSettings({ colorIds: [] }).then(render) }, `Volver a gris las ${colorCount}`)) : null]),
          row('prices', 'tag', 'Precios de las cartas', lk.showPrices ? 'Sí' : 'No', [
            toggle('showPrices', 'Mostrar el precio en cada carta', 'Tendencia de Cardmarket, abajo a la izquierda')])),
        group('Organizar',
          row('add', 'plus', 'Añadir cartas', null, null, () => addCards()),
          row('sort', 'sort', 'Ordenar cartas', lk.sortedBy ? SORT_KEYS[lk.sortedBy]?.label : 'A mano', [
            h('div', { class: 'sort-list' }, Object.entries(SORT_KEYS).map(([k, v]) => h('button', {
              type: 'button', class: 'sort-opt', onclick: () => sortBinder(k).then(render),
            }, v.label, icon('chevron')))),
            h('p', { class: 'muted' }, 'Coloca las cartas en ese orden desde la primera página. Después puedes seguir moviéndolas a mano.')]),
          row('pages', 'book', 'Páginas', `${binder.pages} página${binder.pages === 1 ? '' : 's'}`, [
            h('p', { class: 'muted' }, 'Pasa el ratón por una página para moverla o borrarla con los botones de abajo.'),
            h('div', { class: 'actions' }, h('button', { class: 'btn btn-sm', onclick: () => addPage().then(render) }, 'Añadir página'))])),
        group('Binder',
          row('name', 'pencil', 'Nombre', binder.name, [nameForm()]),
          row('cover', 'image', 'Portada', binder.settings?.cover ? (binder.settings.cover.kind === 'card' ? 'Carta' : 'Imagen') : 'Color', [coverForm()]),
          row('delete', 'trash', 'Borrar binder', null, null, () => deleteBinder())),
      );
      title.textContent = binder.name;
    };
    const nameForm = () => {
      const name = h('input', { value: binder.name, maxLength: 80, required: true });
      return h('form', {
        class: 'form panel-form',
        onsubmit: async (e) => {
          e.preventDefault();
          try {
            binder = await store.updateBinder(binder.id, { name: name.value.trim() });
            panelOpen.delete('name');
            paint();
            render();
          } catch (err) { toast(errorMessage(err), 'error'); }
        },
      }, name, h('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, 'Guardar nombre'));
    };
    const coverForm = () => {
      const sel = coverPicker({ color: binder.cover_color, cover: binder.settings?.cover });
      const save = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, 'Guardar portada');
      save.addEventListener('click', async () => {
        save.disabled = true;
        try {
          const { cover_color, cover } = await sel.value();
          binder = await store.updateBinder(binder.id, { cover_color, settings: { ...look(), cover } });
          album.style.setProperty('--cover', cover_color);
          panelOpen.delete('cover');
          paint();
          render();
          toast('Portada guardada.');
        } catch (err) { toast(errorMessage(err), 'error'); save.disabled = false; }
      });
      return h('div', { class: 'panel-form' }, sel.el, save);
    };
    const title = h('h2', {}, binder.name);
    const undoBtn = h('button', { class: 'panel-undo', type: 'button', title: 'Deshacer el último cambio', 'aria-label': 'Deshacer el último cambio', onclick: () => undo().then(render) }, icon('undo'));
    const footNote = h('span', {});
    onUndoChange = () => {
      undoBtn.disabled = !undoStack.length;
      footNote.textContent = undoStack.length ? `Guardado · puedes deshacer «${undoStack.at(-1).label}»` : 'Todo guardado en la nube';
    };
    onUndoChange();
    panelEl = h('aside', { class: 'side-panel', 'aria-label': 'Ajustes del binder' },
      h('header', { class: 'side-panel-head' }, title,
        h('div', { class: 'side-panel-actions' },
          h('button', { class: 'panel-icon', type: 'button', title: 'Plegar todo', 'aria-label': 'Plegar todo', onclick: () => { panelOpen.clear(); render(); } }, icon('collapse')),
          h('button', { class: 'panel-icon', type: 'button', title: 'Cerrar', 'aria-label': 'Cerrar ajustes', onclick: close }, icon('close')))),
      h('div', { class: 'side-panel-scroll' }, body),
      h('footer', { class: 'side-panel-foot' },
        h('div', { class: 'panel-status' }, icon('cloud'), footNote),
        undoBtn));
    render();
    document.body.append(panelEl);
    document.body.classList.add('binder-panel-open');
    // El panel empieza justo debajo de la barra superior (en el móvil la barra es más alta)
    const placePanel = () => {
      if (!panelEl) { window.removeEventListener('resize', placePanel); return; }
      const bar = document.querySelector('.topbar');
      document.documentElement.style.setProperty('--panel-top', `${Math.max(0, bar ? bar.getBoundingClientRect().bottom : 0)}px`);
    };
    placePanel();
    window.addEventListener('resize', placePanel);
    settingsTab.setAttribute('aria-expanded', 'true');
  }

  async function deleteBinder() {
    if (!(await confirmDialog(`Se borrará «${binder.name}» con todas sus celdas. No se puede deshacer.`, 'Borrar binder'))) return;
    try {
      for (const s of slots.filter((x) => x.kind === 'photo')) await photos.remove(s.photo_path);
      await store.deleteBinder(binder.id);
      toast('Binder borrado.');
      go('/');
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  // Deshacer: los cambios del panel se guardan al momento; se puede volver atrás el último
  const undoStack = [];
  let onUndoChange = () => {};
  function pushUndo(label, fn) {
    undoStack.push({ label, fn });
    if (undoStack.length > 20) undoStack.shift();
    onUndoChange();
  }
  async function undo() {
    const last = undoStack.pop();
    onUndoChange();
    if (!last) return;
    try { await last.fn(); paint(); toast(`Deshecho: ${last.label}.`); } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function saveSettings(patch, { record = true } = {}) {
    try {
      const prev = { ...(binder.settings ?? {}) };
      binder = await store.updateBinder(binder.id, { settings: { ...look(), ...patch } });
      if (record) pushUndo('cambio de ajustes', async () => { binder = await store.updateBinder(binder.id, { settings: prev }); });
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
      const prev = { rows: binder.rows, cols: binder.cols };
      await applyLayout({ rows, cols });
      pushUndo('tamaño de cuadrícula', () => applyLayout(prev));
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  async function applyLayout({ rows, cols }) {
    binder = await store.updateBinder(binder.id, { rows, cols, pages: pagesForLayout(slots, binder, rows, cols) });
    size = pageSize(binder);
    album.style.setProperty('--rows', rows);
    album.style.setProperty('--cols', cols);
    view = 0;
    paint();
  }

  // Ordenar las cartas del binder de una vez (las fotos van al final); se quitan los huecos
  const SORT_KEYS = {
    number: { label: 'Expansión y número', fn: (a, b) => (a.set_name ?? '').localeCompare(b.set_name ?? '', 'es') || String(a.card_number).localeCompare(String(b.card_number), 'es', { numeric: true }) },
    dex: { label: 'Número de Pokédex', fn: (a, b) => ((a.dex_ids?.[0] ?? 9999) - (b.dex_ids?.[0] ?? 9999)) || latinName(a.card_name).localeCompare(latinName(b.card_name), 'es') },
    name: { label: 'Nombre', fn: (a, b) => latinName(a.card_name).localeCompare(latinName(b.card_name), 'es') },
    price: { label: 'Precio (de más a menos)', fn: (a, b) => (Number(b.price_eur) || 0) - (Number(a.price_eur) || 0) },
    owned: { label: 'Las que tengo primero', fn: (a, b) => Number(b.owned) - Number(a.owned) || a.position - b.position },
  };
  async function sortBinder(key) {
    const sk = SORT_KEYS[key];
    if (!(await confirmDialog(`Se ordenarán todas las cartas por «${sk.label}» desde la primera página, sin huecos. Podrás deshacerlo.`, 'Ordenar'))) return;
    const cards = slots.filter((x) => x.kind === 'card').sort(sk.fn);
    const rest = slots.filter((x) => x.kind !== 'card').sort((a, b) => a.position - b.position);
    const before = slots.map((x) => ({ id: x.id, position: x.position }));
    const changes = [...cards, ...rest].map((x, i) => ({ id: x.id, position: i })).filter((c) => slots.find((x) => x.id === c.id).position !== c.position);
    await applyPositions(changes);
    pushUndo('ordenar cartas', () => applyPositions(before.filter((b) => slots.find((x) => x.id === b.id)?.position !== b.position)));
    binder = await store.updateBinder(binder.id, { settings: { ...look(), sortedBy: key } });
    view = 1;
    paint();
    toast(`Cartas ordenadas por ${sk.label.toLowerCase()}.`);
  }
  async function applyPositions(changes) {
    for (const c of changes) slots.find((x) => x.id === c.id).position = c.position;
    await store.moveSlots(changes);
    paint();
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
      repaintTimer = setTimeout(() => { if (!document.querySelector('dialog[open]') && !flipping) paint(); }, 400);
    });
  }

  async function addPage() {
    try {
      binder = await store.updateBinder(binder.id, { pages: binder.pages + 1 });
      view = spreadOfPage(binder.pages - 1, wide.matches);
      paint();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }

  paint();
  startEnrich(slots);
}
