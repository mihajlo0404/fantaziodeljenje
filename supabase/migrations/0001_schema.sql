-- =====================================================================
-- 0001_schema.sql — tabele, indeksi, view-ovi
-- Pokreni u Supabase SQL editoru PRVI.
-- =====================================================================

-- ---------- Korisnici ----------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  is_admin     boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ---------- Podešavanja (uvek tačno jedan red, id = 1) ----------
create table public.settings (
  id                  int primary key default 1 check (id = 1),
  starters_count      int not null default 4 check (starters_count > 0),
  bench_count         int not null default 2 check (bench_count >= 0),
  budget              numeric(7,2) not null default 60 check (budget > 0),
  captain_multiplier  numeric(4,2) not null default 2 check (captain_multiplier >= 1),
  -- igrači sa klupe donose ovaj deo svojih poena (ne menjaju se sa starterima)
  bench_multiplier    numeric(4,2) not null default 0.5 check (bench_multiplier >= 0),
  transfers_per_round int not null default 2 check (transfers_per_round >= 0),
  -- promena cene posle kola: (poeni - price_baseline) * price_step
  price_baseline      numeric(5,1) not null default 50,
  price_step          numeric(6,3) not null default 0.01,
  -- odsutan učenik: fiksna promena cene (kao u Evroligi: -0.1)
  absent_price_change numeric(5,2) not null default -0.1,
  -- cena ne može da padne ispod ovoga
  price_min           numeric(7,2) not null default 6,
  updated_at          timestamptz not null default now()
);
insert into public.settings (id) values (1);

-- ---------- Tromesečja ----------
create table public.terms (
  id         bigint generated always as identity primary key,
  name       text not null,
  sort_order int not null default 0
);

-- ---------- Igrači (učenici) i treneri ----------
create table public.players (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  role       text not null check (role in ('student', 'coach')),
  price      numeric(7,2) not null check (price > 0),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Kola (jedno kolo = jedan kontrolni) ----------
create table public.rounds (
  id       bigint generated always as identity primary key,
  term_id  bigint not null references public.terms(id) on delete restrict,
  number   int not null unique check (number > 0),
  name     text not null,
  deadline timestamptz not null,
  status   text not null default 'upcoming' check (status in ('upcoming', 'scored'))
);
create index rounds_term_idx on public.rounds(term_id);

-- ---------- Rezultati kontrolnog ----------
create table public.round_results (
  round_id  bigint not null references public.rounds(id) on delete cascade,
  player_id uuid   not null references public.players(id) on delete cascade,
  points    int    not null default 0 check (points between 0 and 100),
  absent    boolean not null default false,
  primary key (round_id, player_id),
  check (not absent or points = 0)
);

-- ---------- Istorija cena ----------
create table public.player_prices (
  player_id    uuid   not null references public.players(id) on delete cascade,
  round_id     bigint not null references public.rounds(id) on delete cascade,
  price_before numeric(7,2) not null,
  price_after  numeric(7,2) not null,
  primary key (player_id, round_id)
);

-- ---------- Fantasy timovi ----------
create table public.fantasy_teams (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.profiles(id) on delete cascade,
  name       text not null,
  -- neiskorišćeni krediti; null dok korisnik prvi put ne sačuva tim
  bank       numeric(7,2),
  created_at timestamptz not null default now()
);

-- ---------- Postava tima po kolu ----------
create table public.lineups (
  team_id     uuid   not null references public.fantasy_teams(id) on delete cascade,
  round_id    bigint not null references public.rounds(id) on delete cascade,
  player_id   uuid   not null references public.players(id) on delete restrict,
  slot        text   not null check (slot in ('starter', 'bench', 'coach')),
  bench_order int,
  is_captain  boolean not null default false,
  primary key (team_id, round_id, player_id),
  check (not is_captain or slot = 'starter'),
  check ((slot = 'bench') = (bench_order is not null))
);
create unique index lineups_one_captain on public.lineups(team_id, round_id) where is_captain;
create unique index lineups_one_coach   on public.lineups(team_id, round_id) where slot = 'coach';
create index lineups_round_idx on public.lineups(round_id);

-- ---------- Poeni timova po kolu ----------
create table public.team_round_scores (
  team_id  uuid   not null references public.fantasy_teams(id) on delete cascade,
  round_id bigint not null references public.rounds(id) on delete cascade,
  points   numeric(8,1) not null,
  primary key (team_id, round_id)
);

-- ---------- Rang-lista ----------
create view public.leaderboard with (security_invoker = on) as
select
  t.id                         as team_id,
  t.name                       as team_name,
  p.display_name,
  coalesce(sum(s.points), 0)   as total_points,
  rank() over (order by coalesce(sum(s.points), 0) desc) as rank
from public.fantasy_teams t
join public.profiles p on p.id = t.user_id
left join public.team_round_scores s on s.team_id = t.id
group by t.id, t.name, p.display_name;
