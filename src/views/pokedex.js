// Pokédex: los 1025 Pokémon. En color los que tienes en alguna carta.
import { loadSpecies, GENERATIONS, generationOf, displayName, spriteUrl } from '../lib/pokedex.js';
import { ownedIndex } from '../lib/store.js';
import { h, errorMessage } from '../ui.js';
import { openCardPicker } from './cardPicker.js';
import { addManyToBinder } from './addTo.js';

export async function pokedexView(root) {
  const head = h('div', { class: 'stat-row' });
  const grid = h('div', { class: 'dex-grid' }, h('p', { class: 'muted' }, 'Cargando la Pokédex…'));
  let gen = 0;
  let onlyMissing = false;
  const genChips = h('div', { class: 'chips' },
    [{ n: 0, label: 'Todas' }, ...GENERATIONS.map((g) => ({ n: g.n, label: `${g.n}.ª ${g.label}` }))].map((g) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(g.n === gen),
      onclick: (e) => {
        gen = g.n;
        genChips.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        e.currentTarget.setAttribute('aria-pressed', 'true');
        paint();
      },
    }, g.label)));
  const missingToggle = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { onlyMissing = e.target.checked; paint(); } }), 'Solo los que me faltan');
  const text = h('input', { type: 'search', placeholder: 'Buscar Pokémon por nombre o número…', oninput: () => paint() });

  root.append(h('div', { class: 'page-head' }, h('h1', {}, 'Pokédex')), head, h('div', { class: 'toolbar' }, text, missingToggle), genChips, grid);

  let species; let owned;
  try {
    [species, owned] = await Promise.all([loadSpecies(), ownedIndex()]);
  } catch (err) {
    grid.replaceChildren(h('p', { class: 'form-msg' }, `No se pudo cargar la Pokédex. ${errorMessage(err)}`));
    return;
  }

  function paint() {
    const have = species.filter((s) => owned.dex.has(s.id)).length;
    const raw = (have / species.length) * 100;
    const pct = raw > 0 && raw < 10 ? Math.round(raw * 10) / 10 : Math.round(raw);
    const inGen = gen ? species.filter((s) => generationOf(s.id) === gen) : species;
    const genHave = inGen.filter((s) => owned.dex.has(s.id)).length;
    head.replaceChildren(
      h('div', { class: 'stat' }, h('strong', {}, `${have} / ${species.length}`), h('span', {}, 'Pokémon con al menos una carta')),
      h('div', { class: 'stat stat-wide' }, h('div', { class: 'bar' }, h('span', { style: { width: `${pct}%` } })), h('span', {}, `${String(pct).replace(".", ",")}% completada${gen ? ` · ${gen}.ª generación: ${genHave}/${inGen.length}` : ''}`)));
    const q = text.value.trim().toLowerCase().replace(/^#/, '');
    const shown = inGen.filter((s) => (!onlyMissing || !owned.dex.has(s.id)) && (!q || s.name.includes(q) || String(s.id) === q));
    grid.replaceChildren(...shown.map((s) => h('button', {
      type: 'button', class: `dex-cell${owned.dex.has(s.id) ? ' have' : ''}`, title: displayName(s.name),
      onclick: () => openCardPicker({
        title: `Cartas de ${displayName(s.name)} · #${s.id}`,
        initial: { name: String(s.id) },
        commitLabel: (n) => (n ? `Poner ${n} en un binder` : 'Poner en un binder'),
        onAdd: async (cards, { owned: have }) => {
          await addManyToBinder(cards, have);
          owned = await ownedIndex();
          paint();
        },
      }),
    },
    h('img', { src: spriteUrl(s.id), alt: '', loading: 'lazy', width: 72, height: 72 }),
    h('span', { class: 'dex-num' }, `#${String(s.id).padStart(4, '0')}`),
    h('span', { class: 'dex-name' }, displayName(s.name)))));
    if (!shown.length) grid.replaceChildren(h('p', { class: 'muted' }, 'Ningún Pokémon coincide.'));
  }
  paint();
}
