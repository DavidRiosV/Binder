-- Binder · estructura de la base de datos (fase 1)
-- Pégalo entero en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez.

create table if not exists public.binders (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  kind        text not null default 'free' check (kind in ('free', 'set')),
  lang        text,
  set_id      text,
  set_name    text,
  rows        int  not null default 3 check (rows between 1 and 6),
  cols        int  not null default 3 check (cols between 1 and 6),
  pages       int  not null default 10 check (pages between 1 and 200),
  cover_color text not null default '#e4572e',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.slots (
  id          uuid primary key default gen_random_uuid(),
  binder_id   uuid not null references public.binders (id) on delete cascade,
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position    int  not null check (position >= 0),
  kind        text not null check (kind in ('card', 'photo')),
  card_id     text,
  card_lang   text,
  card_name   text,
  card_number text,
  card_image  text,
  set_name    text,
  owned       boolean not null default false,
  photo_path  text,
  title       text,
  updated_at  timestamptz not null default now(),
  -- deferrable para poder intercambiar dos celdas en una sola operación
  constraint slots_binder_position_key unique (binder_id, position) deferrable initially deferred
);

create index if not exists slots_binder_idx on public.slots (binder_id);
create index if not exists binders_owner_idx on public.binders (owner);

-- Los proyectos nuevos de Supabase no dan permisos por defecto: solo usuarios con sesión.
grant select, insert, update, delete on public.binders to authenticated;
grant select, insert, update, delete on public.slots   to authenticated;
revoke all on public.binders, public.slots from anon;

alter table public.binders enable row level security;
alter table public.slots   enable row level security;

drop policy if exists "binders: solo el dueño" on public.binders;
create policy "binders: solo el dueño" on public.binders
  for all using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists "slots: solo el dueño" on public.slots;
create policy "slots: solo el dueño" on public.slots
  for all using (owner = auth.uid())
  with check (
    owner = auth.uid()
    and exists (select 1 from public.binders b where b.id = binder_id and b.owner = auth.uid())
  );

-- Intercambia o mueve celdas de forma atómica: [{"id": "...", "position": 3}, ...]
create or replace function public.move_slots(changes jsonb)
returns void language plpgsql security invoker as $$
declare c jsonb;
begin
  for c in select * from jsonb_array_elements(changes) loop
    update public.slots set position = (c->>'position')::int, updated_at = now()
     where id = (c->>'id')::uuid and owner = auth.uid();
  end loop;
end $$;

revoke execute on function public.move_slots(jsonb) from public, anon;
grant execute on function public.move_slots(jsonb) to authenticated;

-- Fotos: bucket privado, cada usuario solo en su carpeta {uid}/...
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "photos: leer las mías" on storage.objects;
create policy "photos: leer las mías" on storage.objects for select
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "photos: subir las mías" on storage.objects;
create policy "photos: subir las mías" on storage.objects for insert
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "photos: borrar las mías" on storage.objects;
create policy "photos: borrar las mías" on storage.objects for delete
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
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
