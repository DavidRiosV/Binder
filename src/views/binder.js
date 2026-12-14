import * as store from '../lib/store.js';
import * as photos from '../lib/photos.js';
import { imageUrl, langLabel } from '../lib/tcgdex.js';
import { pageSize, slotsOnPage, moveSlot, spreads, spreadOfPage } from '../lib/grid.js';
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

  const size = pageSize(binder);
  const wide = window.matchMedia('(min-width: 900px)');
  let view = 0; // índice de la vista (doble página en pantallas anchas, una página en móvil)
  let moving = null; // posición de la celda que se está moviendo

  const pageLabel = h('span', { class: 'page-label' });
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
    h('div', { class: 'pager' }, prev, pageLabel, next));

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
        h('div', { class: 'cover-progress' },
          h('div', { class: 'bar', 'aria-label': `${st.pct}% completado` }, h('span', { style: { width: `${st.pct}%` } })),
          h('span', {}, `${st.pct}% completado`))),
      h('div', { class: 'cover-actions' },
        h('button', { class: 'btn btn-primary', onclick: addCards }, 'Añadir cartas'),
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
    prev.disabled = view === 0;
    next.disabled = view >= all.length - 1;
    banner.hidden = moving == null;
    album.classList.toggle('two-up', wide.matches);
    const ghosts = [...album.querySelectorAll('.flipping')];
    album.replaceChildren(...current.map((x) => (x === 'cover' ? coverLeaf() : pageLeaf(x))), ...ghosts);
  }

  function cell(slot, position) {
    const el = h('div', {
      class: `pocket${slot ? ` has-${slot.kind}` : ' empty'}${slot?.kind === 'card' && !slot.owned ? ' missing' : ''}${moving === position ? ' lifted' : ''}`,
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
    if (!slot) el.append(h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'));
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
    return slotSheet(slot);
  }

  function emptyMenu(position) {
    modal('Hueco vacío', (close) => h('div', { class: 'modal-body menu' },
      h('button', { class: 'menu-item', onclick: () => { close(); pickCard(position); } }, h('strong', {}, 'Poner una carta'), h('span', {}, 'Búscala en cualquier idioma')),
      h('button', { class: 'menu-item', onclick: () => { close(); pickPhoto(position); } }, h('strong', {}, 'Poner una foto'), h('span', {}, 'Una carta firmada, gradeada, un sobre…'))));
  }

  function cardRow(card, position) {
    return {
      binder_id: binder.id, position, kind: 'card', owned: true,
      card_id: card.id, card_lang: card.lang, card_name: card.name, card_number: String(card.localId), card_image: card.image ?? null,
      set_name: null,
    };
  }

  function pickCard(position) {
    openSearch({
      title: `Carta para la página ${Math.floor(position / size) + 1}`,
      onPick: async (card) => {
        try {
          slots.push(await store.insertSlot(cardRow(card, position)));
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
          slots.push(await store.insertSlot(cardRow(card, position)));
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
    const isCard = slot.kind === 'card';
    modal(isCard ? slot.card_name : (slot.title || 'Foto'), (close) => {
      const big = h('div', { class: 'detail-img' });
      if (isCard) {
        const src = imageUrl(slot.card_image, 'high');
        big.append(src ? h('img', { src, alt: slot.card_name }) : h('div', { class: 'noimg big' }, h('strong', {}, slot.card_name), h('span', {}, 'Sin imagen en el catálogo')));
      } else {
        const img = h('img', { alt: slot.title || '' });
        photos.url(slot.photo_path).then((u) => { img.src = u; });
        big.append(img);
      }
      const ownedBtn = h('button', {
        class: `btn ${slot.owned ? '' : 'btn-primary'}`,
        onclick: async () => {
          try {
            Object.assign(slot, await store.updateSlot(slot.id, { owned: !slot.owned }));
            close(); paint();
          } catch (err) { toast(errorMessage(err), 'error'); }
        },
      }, slot.owned ? 'Marcar como que me falta' : 'Ya la tengo');
      return h('div', { class: 'modal-body detail' },
        big,
        h('div', { class: 'detail-info' },
          isCard ? h('dl', {},
            h('dt', {}, 'Número'), h('dd', {}, slot.card_number),
            h('dt', {}, 'Idioma'), h('dd', {}, langLabel(slot.card_lang)),
            slot.set_name ? [h('dt', {}, 'Expansión'), h('dd', {}, slot.set_name)] : null,
            h('dt', {}, 'Código'), h('dd', {}, slot.card_id),
            h('dt', {}, 'Estado'), h('dd', {}, slot.owned ? 'La tienes' : 'Te falta')) : null,
          h('div', { class: 'actions stack' },
            isCard ? ownedBtn : null,
            h('button', { class: 'btn', onclick: () => { close(); moving = slot.position; paint(); } }, 'Mover a otro hueco'),
            h('button', {
              class: 'btn btn-danger',
              onclick: async () => {
                try {
                  await store.deleteSlot(slot.id);
                  if (!isCard) await photos.remove(slot.photo_path);
                  slots = slots.filter((s) => s.id !== slot.id);
                  close(); paint();
                } catch (err) { toast(errorMessage(err), 'error'); }
              },
            }, 'Quitar del binder'))));
    }, { wide: true });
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
}
