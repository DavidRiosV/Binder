-- Fase 2: datos de cada carta, precio, colección y ajustes del binder
alter table public.binders add column if not exists settings jsonb not null default '{}'::jsonb;

alter table public.slots add column if not exists set_id           text;
alter table public.slots add column if not exists year             int;
alter table public.slots add column if not exists rarity           text;
alter table public.slots add column if not exists category         text;
alter table public.slots add column if not exists types            text[];
alter table public.slots add column if not exists illustrator      text;
alter table public.slots add column if not exists dex_ids          int[];
alter table public.slots add column if not exists price_eur        numeric(10,2);
alter table public.slots add column if not exists price_updated_at timestamptz;
alter table public.slots add column if not exists details_at       timestamptz;
alter table public.slots add column if not exists acquired_at      date;
alter table public.slots add column if not exists condition        text;
alter table public.slots add column if not exists price_paid       numeric(10,2);
alter table public.slots add column if not exists notes            text;

alter table public.binders drop constraint if exists binders_rows_check;
alter table public.binders drop constraint if exists binders_cols_check;
alter table public.binders add constraint binders_rows_check check (rows between 1 and 6);
alter table public.binders add constraint binders_cols_check check (cols between 1 and 6);

create index if not exists slots_owner_owned_idx on public.slots (owner) where owned;
