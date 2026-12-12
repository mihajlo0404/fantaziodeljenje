-- =====================================================================
-- 0011: „Sve moje fantazi" — spoljne fantazi igre koje korisnik igra
--   (Fantasy Premier League, UCL Fantasy, F1 Fantasy, NBA Fantasy, Evroliga).
--   Ne čuvamo lozinke: samo izbor igre, naziv tima, javni ID tima
--   (za igre koje imaju javne podatke) i ručno upisane poene/plasman.
-- Pokrenuti posle 0010.
-- =====================================================================

create table if not exists public.external_fantasies (
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  game        text not null check (game in ('fpl', 'ucl', 'f1', 'nba', 'euroleague')),
  team_name   text not null default '' check (char_length(team_name) <= 60),
  external_id text not null default '' check (external_id ~ '^[0-9]{0,12}$'),
  points      numeric(10,1),
  rank        integer check (rank is null or rank > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, game)
);

alter table public.external_fantasies enable row level security;

drop policy if exists "external_fantasies: svoje" on public.external_fantasies;
create policy "external_fantasies: svoje" on public.external_fantasies for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.external_fantasies to authenticated;
