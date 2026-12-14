# Fase 1: binders básicos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app where a user signs up, creates virtual binders (free or master set), fills grid pages with TCGdex cards in any language (Chinese included) or own photos, marks cards owned/missing and reorders cells by drag and drop.

**Architecture:** Static Vite site (vanilla JS ES modules, no framework) talking directly to TCGdex (card data, no key) and Supabase (auth, Postgres with RLS, Storage for photos). Pure logic (grid math, API URL building) lives in `src/lib/` and is unit-tested with Vitest; views in `src/views/` render into `#app` via a hash router.

**Tech Stack:** Vite 6, Vitest, @supabase/supabase-js v2, TCGdex REST v2 (`https://api.tcgdex.net/v2/{lang}/...`).

**Spec:** https://claude.ai/artifact/5mnPubG25PHjs7JgcUshWw ("Binder: diseño de la app", fase 1)

## Global Constraints

- UI copy in Spanish. App name: "Binder" (provisional).
- No secrets in the repo: only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public by design), read from `import.meta.env`.
- Every table has RLS; a user can only read/write their own rows (sharing comes in fase 4).
- Saves are per cell (row in `slots`), never the whole binder, so two devices don't overwrite each other.
- Page sizes: 2x2, 3x3, 3x4, 4x4. Photos resized client-side to max 1000 px, JPEG ~0.8 (≈200 KB) before upload.
- TCGdex languages: en, es, fr, de, it, pt, ja, ko, zh-tw, zh-cn (labels in Spanish; Chinese shown as "Chino tradicional" / "Chino simplificado").
- Own visual design (dark, cards first). Must not copy pkmnbindr name, logo or look.
- Each module uses ES module scope (no globals) — avoids the name clashes seen in Lista Juegos.

## Review Focus

- Card without image (`image` missing in TCGdex, common in zh/ko): cell shows name + number placeholder, never a broken image. → Task 2 `imageUrl(undefined)` test.
- Master set larger than pages × rows × cols: binder grows pages so every card gets a slot. → Task 2 `pagesNeeded` test.
- Dragging a cell onto an occupied cell swaps them; onto empty moves it; across pages works. → Task 2 `moveSlot` tests.
- Search returning 0 results or network error: friendly message, app keeps working. → Task 5 manual check.
- Supabase not configured (missing env): app shows a setup message instead of a blank page. → Task 3 `isConfigured` test.

---

### Task 1: Scaffold

**Files:** Create `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/styles.css`, `.gitignore`, `.env.example`, `README.md`.

- [ ] `npm create`-equivalent by hand: deps `@supabase/supabase-js`; devDeps `vite`, `vitest`. Scripts: `dev`, `build`, `test` (`vitest run`). `vite.config.js` sets `base: './'` (works on GitHub Pages subpath).
- [ ] `npm run build` succeeds. Commit.

### Task 2: Pure logic — `src/lib/grid.js`, `src/lib/tcgdex.js`

**Interfaces (Produces):**
- `pageSize(binder) -> number` (rows*cols)
- `pagesNeeded(cardCount, rows, cols, minPages) -> number`
- `slotsOnPage(slots, page, size) -> Array<slot|null>` (length = size, indexed by `position - page*size`)
- `moveSlot(slots, fromPos, toPos) -> Array<{id, position}>` (changed rows only; swap if target occupied)
- `LANGS: Array<{code, label}>`
- `imageUrl(base, quality='low') -> string|null` (`${base}/${quality}.webp`, null if no base)
- `cardsUrl({lang, name, setId, page, perPage}) -> string` (uses `name=like:`, `set.id=eq:`, `pagination:page`, `pagination:itemsPerPage`)
- `searchCards(params) -> Promise<CardResume[]>` (each result tagged `lang`)
- `listSets(lang) -> Promise<SetResume[]>`, `getSet(lang, id) -> Promise<Set>`

- [ ] Tests in `tests/grid.test.js`, `tests/tcgdex.test.js` (fetch mocked) covering Review Focus items 1–3 plus: `cardsUrl({lang:'zh-cn', name:'皮卡丘', page:2, perPage:30})` encodes name and contains `/v2/zh-cn/cards?`.
- [ ] Implement, tests pass, commit.

### Task 3: Supabase — `supabase/schema.sql`, `src/lib/supabase.js`, `src/lib/store.js`

**Schema:** `binders(id uuid pk, owner uuid default auth.uid(), name text, kind text check in ('free','set'), lang text, set_id text, rows int, cols int, pages int, cover_color text, created_at, updated_at)`; `slots(id uuid pk, binder_id fk on delete cascade, owner uuid default auth.uid(), position int, kind text check in ('card','photo'), card_id, card_lang, card_name, card_number, card_image, set_name, owned bool default false, photo_path, title, unique(binder_id, position))`. RLS `owner = auth.uid()` on both. Storage bucket `photos` (private) with policies limiting to `{uid}/...` paths.

**Interfaces:** `isConfigured() -> bool`; `store.listBinders()`, `createBinder(data) -> binder`, `updateBinder(id, patch)`, `deleteBinder(id)`, `getBinder(id)`, `listSlots(binderId)`, `upsertSlot(slot)`, `updatePositions(changes)`, `deleteSlot(id)`, `bulkInsertSlots(rows)`; `photos.resize(file) -> Blob`, `photos.upload(blob) -> path`, `photos.url(path) -> signed URL`.

- [ ] Test `isConfigured` with/without env. Implement. Commit.

### Task 4: Shell, auth and "Mis binders"

**Files:** `src/router.js`, `src/views/login.js`, `src/views/binders.js`, `src/ui.js` (h() element helper, toast, modal).

- [ ] Login/registro (email + password, magic link optional). Mis binders: cards with cover colour, name, owned/total. Dialog "Nuevo binder": name, type (libre / master set → pick language + set), page size, pages, colour. Master set creates slots in card order (`pagesNeeded`).
- [ ] Manual check in browser. Commit.

### Task 5: Binder view

**Files:** `src/views/binder.js`, `src/views/search.js`.

- [ ] Page grid with prev/next, page indicator, "Añadir página". Empty cell → menu: Buscar carta / Subir foto. Card cell → toggle "La tengo" (missing = greyscale), Quitar, ficha grande. HTML5 drag & drop + tap "Mover" fallback for mobile, both via `moveSlot`.
- [ ] Search panel: text, languages multi-select (default es+en), set filter, results grouped by language, "Cargar más".
- [ ] Progress bar owned/total. Manual check. Commit.

### Task 6: Deploy

- [ ] GitHub Actions workflow building with repo secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and publishing to GitHub Pages. README with setup steps (run `supabase/schema.sql`, set Site URL).
