-- =====================================================================
-- App "Coches" · Base de datos
-- Pega TODO este archivo en Supabase > SQL Editor > New query y pulsa Run.
-- ANTES cambia el email y el nombre de la última línea por los tuyos.
-- =====================================================================

-- Familiares autorizados a ver y apuntar datos
create table if not exists public.miembros (
  email  text primary key,
  nombre text,
  creado timestamptz not null default now()
);

-- ¿El usuario que ha iniciado sesión está en la lista de la familia?
create or replace function public.es_miembro()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.miembros
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.es_miembro() from public;
grant execute on function public.es_miembro() to authenticated;

create table if not exists public.vehiculos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  color       text not null default '#D7263D',
  combustible text not null default 'Gasolina',
  matricula   text,
  creado_por  text default (auth.jwt() ->> 'email'),
  creado      timestamptz not null default now()
);

create table if not exists public.repostajes (
  id             uuid primary key default gen_random_uuid(),
  vehiculo_id    uuid not null references public.vehiculos(id) on delete cascade,
  fecha          date not null,
  litros         numeric(7,2) not null check (litros > 0),
  precio_litro   numeric(6,3),
  total          numeric(8,2) not null check (total >= 0),
  km_totales     integer not null check (km_totales >= 0),
  deposito_lleno boolean not null default true,
  notas          text,
  foto_surtidor  text,
  foto_cuadro    text,
  registrado_por text default (auth.jwt() ->> 'email'),
  creado         timestamptz not null default now()
);
create index if not exists repostajes_vehiculo_idx on public.repostajes (vehiculo_id, km_totales);

-- Seguridad: solo los miembros de la familia pueden leer y escribir
alter table public.miembros   enable row level security;
alter table public.vehiculos  enable row level security;
alter table public.repostajes enable row level security;

drop policy if exists "familia_miembros" on public.miembros;
create policy "familia_miembros" on public.miembros
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

drop policy if exists "familia_vehiculos" on public.vehiculos;
create policy "familia_vehiculos" on public.vehiculos
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

drop policy if exists "familia_repostajes" on public.repostajes;
create policy "familia_repostajes" on public.repostajes
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

-- Almacén privado para las fotos del surtidor y del cuadro
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do nothing;

drop policy if exists "familia_fotos_leer" on storage.objects;
create policy "familia_fotos_leer" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and public.es_miembro());

drop policy if exists "familia_fotos_subir" on storage.objects;
create policy "familia_fotos_subir" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.es_miembro());

drop policy if exists "familia_fotos_borrar" on storage.objects;
create policy "familia_fotos_borrar" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.es_miembro());

-- ===> CAMBIA ESTO: tu email y tu nombre (eres el primer miembro) <===
insert into public.miembros (email, nombre)
values ('tu-email@ejemplo.com', 'Tu nombre')
on conflict (email) do nothing;
