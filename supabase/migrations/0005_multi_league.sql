-- =====================================================================
-- 0005_multi_league.sql — više liga: svako može da napravi ligu,
-- pozove prijatelje kodom, doda svoje igrače i izabere temu.
--
-- Pokreni POSLE 0001–0003 (i 0004 ako ga imaš). Postojeći podaci
-- (igrači, kola, timovi) prelaze u jednu ligu "Odeljenje Fantazi".
-- =====================================================================

-- ---------- Lige ----------
create table public.leagues (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(trim(name)) between 2 and 60),
  description         text not null default '',
  theme               text not null default 'classroom',
  scene               text,                                  -- null = scena iz teme
  labels              jsonb not null default '{}'::jsonb,    -- sopstveni nazivi (igrač, trener, klupe…)
  accent              text check (accent is null or accent ~ '^#[0-9a-fA-F]{6}$'),
  owner_id            uuid references public.profiles(id) on delete set null,
  invite_code         text not null unique
                      default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  is_public           boolean not null default false,  -- vidljiva u "Javne lige", ulazak bez koda
  reveal_lineups      boolean not null default false,  -- tuđi timovi vidljivi posle roka kola
  -- sastav tima
  starters_count      int not null default 4 check (starters_count between 1 and 15),
  bench_count         int not null default 2 check (bench_count between 0 and 15),
  coach_enabled       boolean not null default true,
  coach_points_mode   text not null default 'average' check (coach_points_mode in ('average', 'manual')),
  -- pravila
  budget              numeric(7,2) not null default 60 check (budget > 0),
  captain_multiplier  numeric(4,2) not null default 2 check (captain_multiplier >= 1),
  bench_multiplier    numeric(4,2) not null default 0.5 check (bench_multiplier >= 0),
  transfers_per_round int not null default 2 check (transfers_per_round >= 0),
  points_min          numeric(6,1) not null default 0,
  points_max          numeric(6,1) not null default 100,
  -- cene
  price_baseline      numeric(6,1) not null default 50,
  price_step          numeric(6,3) not null default 0.01,
  absent_price_change numeric(5,2) not null default -0.1,
  price_min           numeric(7,2) not null default 6,
  created_at          timestamptz not null default now(),
  check (points_max > points_min)
);

create table public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index league_members_user_idx on public.league_members(user_id);

-- ---------- league_id na postojećim tabelama ----------
alter table public.terms         add column league_id uuid references public.leagues(id) on delete cascade;
alter table public.players       add column league_id uuid references public.leagues(id) on delete cascade;
alter table public.players       add column subtitle text not null default '';
alter table public.rounds        add column league_id uuid references public.leagues(id) on delete cascade;
alter table public.fantasy_teams add column league_id uuid references public.leagues(id) on delete cascade;

-- ---------- Prenos postojećih podataka u jednu ligu ----------
do $$
declare
  v_league uuid;
  v_owner  uuid;
  s        jsonb;
begin
  if exists (select 1 from public.terms) or exists (select 1 from public.players)
     or exists (select 1 from public.rounds) or exists (select 1 from public.fantasy_teams) then

    select id into v_owner from public.profiles order by is_admin desc, created_at limit 1;
    select to_jsonb(x) into s from public.settings x where id = 1;
    s := coalesce(s, '{}'::jsonb);

    insert into public.leagues (
      name, theme, owner_id, starters_count, bench_count, budget, captain_multiplier,
      bench_multiplier, transfers_per_round, price_baseline, price_step, absent_price_change, price_min
    ) values (
      'Odeljenje Fantazi', 'classroom', v_owner,
      coalesce((s->>'starters_count')::int, 4),
      coalesce((s->>'bench_count')::int, 2),
      coalesce((s->>'budget')::numeric, 60),
      coalesce((s->>'captain_multiplier')::numeric, 2),
      coalesce((s->>'bench_multiplier')::numeric, 0.5),
      coalesce((s->>'transfers_per_round')::int, 2),
      coalesce((s->>'price_baseline')::numeric, 50),
      coalesce((s->>'price_step')::numeric, 0.01),
      coalesce((s->>'absent_price_change')::numeric, -0.1),
      coalesce((s->>'price_min')::numeric, 6)
    ) returning id into v_league;

    update public.terms         set league_id = v_league;
    update public.players       set league_id = v_league;
    update public.rounds        set league_id = v_league;
    update public.fantasy_teams set league_id = v_league;

    insert into public.league_members (league_id, user_id, role)
    select v_league, p.id,
           case when p.id = v_owner then 'owner' when p.is_admin then 'admin' else 'member' end
    from public.profiles p
    where p.id = v_owner or exists (select 1 from public.fantasy_teams t where t.user_id = p.id);
  end if;
end;
$$;

alter table public.terms         alter column league_id set not null;
alter table public.players       alter column league_id set not null;
alter table public.rounds        alter column league_id set not null;
alter table public.fantasy_teams alter column league_id set not null;

create index terms_league_idx   on public.terms(league_id);
create index players_league_idx on public.players(league_id);
create index rounds_league_idx  on public.rounds(league_id);

-- broj kola je jedinstven unutar lige, jedan tim po korisniku po ligi
alter table public.rounds        drop constraint if exists rounds_number_key;
alter table public.rounds        add constraint rounds_league_number_key unique (league_id, number);
alter table public.fantasy_teams drop constraint if exists fantasy_teams_user_id_key;
alter table public.fantasy_teams add constraint fantasy_teams_league_user_key unique (league_id, user_id);
-- izlazak iz lige briše i tim
alter table public.fantasy_teams add constraint fantasy_teams_member_fkey
  foreign key (league_id, user_id) references public.league_members(league_id, user_id) on delete cascade;

-- brisanje lige briše i timove i igrače; pojedinačni igrač iz nečijeg tima se i dalje ne može obrisati
-- (provera se odlaže do kraja transakcije, posle kaskadnog brisanja postava)
alter table public.lineups drop constraint if exists lineups_player_id_fkey;
alter table public.lineups add constraint lineups_player_id_fkey
  foreign key (player_id) references public.players(id) on delete no action
  deferrable initially deferred;

-- poeni mogu biti decimalni i u opsegu koji liga odredi (proverava trigger)
alter table public.round_results drop constraint if exists round_results_points_check;
alter table public.round_results alter column points type numeric(6,1);

-- ---------- Stari objekti ----------
drop view if exists public.leaderboard;
drop function if exists public.current_round_id();
drop table if exists public.settings;

drop policy if exists "terms: ulogovani čitaju"            on public.terms;
drop policy if exists "terms: admin menja"                 on public.terms;
drop policy if exists "players: ulogovani čitaju"          on public.players;
drop policy if exists "players: admin menja"               on public.players;
drop policy if exists "rounds: ulogovani čitaju"           on public.rounds;
drop policy if exists "rounds: admin menja"                on public.rounds;
drop policy if exists "round_results: ulogovani čitaju"    on public.round_results;
drop policy if exists "round_results: admin menja"         on public.round_results;
drop policy if exists "player_prices: ulogovani čitaju"    on public.player_prices;
drop policy if exists "player_prices: admin menja"         on public.player_prices;
drop policy if exists "team_round_scores: ulogovani čitaju" on public.team_round_scores;
drop policy if exists "team_round_scores: admin menja"     on public.team_round_scores;
drop policy if exists "fantasy_teams: ulogovani čitaju"    on public.fantasy_teams;
drop policy if exists "fantasy_teams: vlasnik ili admin menja" on public.fantasy_teams;
drop policy if exists "fantasy_teams: admin briše"         on public.fantasy_teams;
drop policy if exists "lineups: vlasnik ili admin čita"    on public.lineups;
drop policy if exists "lineups: admin menja"               on public.lineups;

-- ---------- Rang-lista po ligi ----------
create view public.leaderboard with (security_invoker = on) as
select
  t.league_id,
  t.id                       as team_id,
  t.name                     as team_name,
  t.user_id,
  p.display_name,
  coalesce(sum(s.points), 0) as total_points,
  rank() over (partition by t.league_id order by coalesce(sum(s.points), 0) desc) as rank
from public.fantasy_teams t
join public.profiles p on p.id = t.user_id
left join public.team_round_scores s on s.team_id = t.id
group by t.league_id, t.id, t.name, t.user_id, p.display_name;


-- =====================================================================
-- Pomoćne funkcije za RLS (security definer → nema rekurzije u policy-jima)
-- =====================================================================
create or replace function public.is_member(p_league uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_members where league_id = p_league and user_id = auth.uid());
$$;

create or replace function public.is_league_admin(p_league uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.league_members
    where league_id = p_league and user_id = auth.uid() and role in ('owner', 'admin')
  );
$$;

create or replace function public.round_league(p_round bigint)
returns uuid language sql stable security definer set search_path = '' as $$
  select league_id from public.rounds where id = p_round;
$$;

create or replace function public.team_league(p_team uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select league_id from public.fantasy_teams where id = p_team;
$$;

-- Ko vidi postavu tima: vlasnik, admin lige, a ostali članovi tek posle roka (ako liga to dozvoljava)
create or replace function public.can_see_lineup(p_team uuid, p_round bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.fantasy_teams t
    where t.id = p_team and (
      t.user_id = auth.uid()
      or public.is_league_admin(t.league_id)
      or (
        public.is_member(t.league_id)
        and exists (
          select 1 from public.leagues l join public.rounds r on r.league_id = l.id
          where l.id = t.league_id and r.id = p_round and l.reveal_lineups and r.deadline <= now()
        )
      )
    )
  );
$$;


-- =====================================================================
-- RLS
-- =====================================================================
alter table public.leagues        enable row level security;
alter table public.league_members enable row level security;

-- leagues
create policy "leagues: članovi i javne"
  on public.leagues for select to authenticated
  using (is_public or (select public.is_member(id)) or (select public.is_admin()));
create policy "leagues: admin lige menja"
  on public.leagues for update to authenticated
  using ((select public.is_league_admin(id))) with check ((select public.is_league_admin(id)));
create policy "leagues: vlasnik briše"
  on public.leagues for delete to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()));
-- INSERT samo kroz rpc create_league()

-- league_members
create policy "league_members: članovi lige čitaju"
  on public.league_members for select to authenticated
  using ((select public.is_member(league_id)) or (select public.is_admin()));
create policy "league_members: admin lige menja uloge"
  on public.league_members for update to authenticated
  using ((select public.is_league_admin(league_id))) with check ((select public.is_league_admin(league_id)));
create policy "league_members: izlazak ili izbacivanje"
  on public.league_members for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_league_admin(league_id)));
-- INSERT samo kroz rpc create_league() / join_league()

-- terms, players, rounds: čitaju članovi, menja admin lige
create policy "terms: članovi čitaju" on public.terms for select to authenticated
  using ((select public.is_member(league_id)) or (select public.is_admin()));
create policy "terms: admin lige menja" on public.terms for all to authenticated
  using ((select public.is_league_admin(league_id))) with check ((select public.is_league_admin(league_id)));

create policy "players: članovi čitaju" on public.players for select to authenticated
  using ((select public.is_member(league_id)) or (select public.is_admin()));
create policy "players: admin lige menja" on public.players for all to authenticated
  using ((select public.is_league_admin(league_id))) with check ((select public.is_league_admin(league_id)));

create policy "rounds: članovi čitaju" on public.rounds for select to authenticated
  using ((select public.is_member(league_id)) or (select public.is_admin()));
create policy "rounds: admin lige menja" on public.rounds for all to authenticated
  using ((select public.is_league_admin(league_id))) with check ((select public.is_league_admin(league_id)));

-- tabele vezane za kolo
create policy "round_results: članovi čitaju" on public.round_results for select to authenticated
  using (public.is_member(public.round_league(round_id)) or (select public.is_admin()));
create policy "round_results: admin lige menja" on public.round_results for all to authenticated
  using (public.is_league_admin(public.round_league(round_id)))
  with check (public.is_league_admin(public.round_league(round_id)));

create policy "player_prices: članovi čitaju" on public.player_prices for select to authenticated
  using (public.is_member(public.round_league(round_id)) or (select public.is_admin()));
create policy "player_prices: admin lige menja" on public.player_prices for all to authenticated
  using (public.is_league_admin(public.round_league(round_id)))
  with check (public.is_league_admin(public.round_league(round_id)));

create policy "team_round_scores: članovi čitaju" on public.team_round_scores for select to authenticated
  using (public.is_member(public.round_league(round_id)) or (select public.is_admin()));
create policy "team_round_scores: admin lige menja" on public.team_round_scores for all to authenticated
  using (public.is_league_admin(public.round_league(round_id)))
  with check (public.is_league_admin(public.round_league(round_id)));

-- fantasy_teams
create policy "fantasy_teams: članovi čitaju" on public.fantasy_teams for select to authenticated
  using ((select public.is_member(league_id)) or (select public.is_admin()));
create policy "fantasy_teams: vlasnik ili admin lige menja" on public.fantasy_teams for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_league_admin(league_id)))
  with check (user_id = (select auth.uid()) or (select public.is_league_admin(league_id)));
create policy "fantasy_teams: admin lige briše" on public.fantasy_teams for delete to authenticated
  using ((select public.is_league_admin(league_id)));

-- lineups
create policy "lineups: vlasnik, admin lige ili posle roka" on public.lineups for select to authenticated
  using (public.can_see_lineup(team_id, round_id));
create policy "lineups: admin lige menja" on public.lineups for all to authenticated
  using (public.is_league_admin(public.team_league(team_id)))
  with check (public.is_league_admin(public.team_league(team_id)));


-- =====================================================================
-- Zaštita kolona i integritet
-- =====================================================================
create or replace function public.protect_team_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.user_id is distinct from old.user_id or new.league_id is distinct from old.league_id then
      raise exception 'Nemate pravo da menjate vlasnika ili ligu tima';
    end if;
    if new.bank is distinct from old.bank and not public.is_league_admin(old.league_id) then
      raise exception 'Nemate pravo da menjate kredite';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.protect_league_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin()
     and new.owner_id is distinct from old.owner_id then
    raise exception 'Vlasnik lige se ne može promeniti';
  end if;
  return new;
end;
$$;
create trigger leagues_protect before update on public.leagues
  for each row execute function public.protect_league_columns();

create or replace function public.protect_member_roles()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'UPDATE' then
      if old.role = 'owner' or new.role = 'owner' then
        raise exception 'Uloga vlasnika se ne može menjati';
      end if;
      if new.user_id is distinct from old.user_id or new.league_id is distinct from old.league_id then
        raise exception 'Nedozvoljena izmena članstva';
      end if;
      return new;
    end if;
    -- DELETE: vlasnik ne može da napusti ligu (osim kad se briše cela liga)
    if old.role = 'owner' and exists (select 1 from public.leagues where id = old.league_id) then
      raise exception 'Vlasnik ne može da napusti ligu – obriši ligu ako je više ne želiš';
    end if;
    return old;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger league_members_protect before update or delete on public.league_members
  for each row execute function public.protect_member_roles();

-- rezultat: igrač iz iste lige kao kolo, poeni u opsegu lige
create or replace function public.check_round_result()
returns trigger language plpgsql set search_path = '' as $$
declare
  l public.leagues;
  v_player_league uuid;
begin
  select lg.* into l from public.leagues lg join public.rounds r on r.league_id = lg.id where r.id = new.round_id;
  select league_id into v_player_league from public.players where id = new.player_id;
  if v_player_league is distinct from l.id then
    raise exception 'Igrač nije iz ove lige';
  end if;
  if not new.absent and (new.points < l.points_min or new.points > l.points_max) then
    raise exception 'Poeni moraju biti između % i %', l.points_min, l.points_max;
  end if;
  return new;
end;
$$;
create trigger round_results_check before insert or update on public.round_results
  for each row execute function public.check_round_result();

-- kolo i period moraju biti iz iste lige
create or replace function public.check_round_term()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select league_id from public.terms where id = new.term_id) is distinct from new.league_id then
    raise exception 'Period nije iz ove lige';
  end if;
  return new;
end;
$$;
create trigger rounds_check_term before insert or update on public.rounds
  for each row execute function public.check_round_term();


-- =====================================================================
-- Registracija: samo profil (timovi se prave ulaskom u ligu)
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;


-- =====================================================================
-- Lige: pravljenje, pregled po kodu, ulazak
-- =====================================================================
create or replace function public.create_league(
  p_name        text,
  p_theme       text,
  p_team_name   text,
  p_period_name text default '1. deo sezone'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Niste prijavljeni';
  end if;
  if (select count(*) from public.leagues where owner_id = auth.uid()) >= 20 then
    raise exception 'Možete imati najviše 20 svojih liga';
  end if;

  insert into public.leagues (name, theme, owner_id)
  values (trim(p_name), coalesce(nullif(p_theme, ''), 'classroom'), auth.uid())
  returning id into v_id;

  insert into public.league_members (league_id, user_id, role) values (v_id, auth.uid(), 'owner');

  select display_name into v_name from public.profiles where id = auth.uid();
  insert into public.fantasy_teams (league_id, user_id, name)
  values (v_id, auth.uid(), coalesce(nullif(trim(p_team_name), ''), 'Tim ' || coalesce(v_name, '')));

  insert into public.terms (league_id, name, sort_order)
  values (v_id, coalesce(nullif(trim(p_period_name), ''), '1. deo sezone'), 1);

  return v_id;
end;
$$;

-- Pregled lige pre ulaska (po kodu ili, za javne lige, po id-ju)
create or replace function public.league_preview(p_code text)
returns table (id uuid, name text, description text, theme text, is_public boolean, member_count bigint, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, l.description, l.theme, l.is_public,
         (select count(*) from public.league_members m where m.league_id = l.id),
         exists (select 1 from public.league_members m where m.league_id = l.id and m.user_id = auth.uid())
  from public.leagues l
  where l.invite_code = upper(trim(p_code))
     or (l.is_public and l.id::text = trim(p_code));
$$;

create or replace function public.join_league(p_code text, p_team_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Niste prijavljeni';
  end if;

  select l.id into v_id from public.leagues l
  where l.invite_code = upper(trim(p_code)) or (l.is_public and l.id::text = trim(p_code));
  if v_id is null then
    raise exception 'Liga sa tim kodom ne postoji';
  end if;
  if (select count(*) from public.league_members where league_id = v_id) >= 200 then
    raise exception 'Liga je popunjena';
  end if;

  insert into public.league_members (league_id, user_id, role)
  values (v_id, auth.uid(), 'member')
  on conflict do nothing;

  select display_name into v_name from public.profiles where id = auth.uid();
  insert into public.fantasy_teams (league_id, user_id, name)
  values (v_id, auth.uid(), coalesce(nullif(trim(p_team_name), ''), 'Tim ' || coalesce(v_name, '')))
  on conflict (league_id, user_id) do nothing;

  return v_id;
end;
$$;


-- =====================================================================
-- Tekuće kolo lige
-- =====================================================================
create or replace function public.current_round_id(p_league uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.rounds
  where league_id = p_league and status = 'upcoming' and deadline > now()
  order by number
  limit 1;
$$;


-- =====================================================================
-- Čuvanje tima
-- =====================================================================
create or replace function public.save_lineup(
  p_round_id   bigint,
  p_starters   uuid[],
  p_bench      uuid[],
  p_coach_id   uuid,
  p_captain_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l              public.leagues;
  v_team         public.fantasy_teams;
  v_round        public.rounds;
  v_students     uuid[];
  v_all          uuid[];
  v_prev_round   bigint;
  v_base_round   bigint;
  v_available    numeric;
  v_cost         numeric;
  v_transfers    int;
  v_prev_coach   uuid;
  v_first_round_of_term boolean;
begin
  if auth.uid() is null then
    raise exception 'Niste prijavljeni';
  end if;

  select * into v_round from public.rounds where id = p_round_id;
  if not found then
    raise exception 'Kolo ne postoji';
  end if;
  select * into l from public.leagues where id = v_round.league_id;

  select * into v_team from public.fantasy_teams
  where league_id = l.id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Niste član ove lige';
  end if;

  if public.current_round_id(l.id) is distinct from p_round_id then
    raise exception 'Tim se može menjati samo za tekuće kolo, pre roka';
  end if;

  p_starters := coalesce(p_starters, '{}');
  p_bench    := coalesce(p_bench, '{}');
  if cardinality(p_starters) <> l.starters_count then
    raise exception 'Startna postava mora imati % igrača', l.starters_count;
  end if;
  if cardinality(p_bench) <> l.bench_count then
    raise exception 'Rezerve moraju imati % igrača', l.bench_count;
  end if;
  if l.coach_enabled and p_coach_id is null then
    raise exception 'Morate izabrati trenera';
  end if;
  if not l.coach_enabled then
    p_coach_id := null;
  end if;

  v_students := p_starters || p_bench;
  if (select count(distinct x) from unnest(v_students) x) <> cardinality(v_students) then
    raise exception 'Isti igrač ne može biti izabran dva puta';
  end if;
  if p_captain_id is null or not (p_captain_id = any(p_starters)) then
    raise exception 'Kapiten mora biti iz startne postave';
  end if;

  if (select count(*) from public.players
      where id = any(v_students) and league_id = l.id and role = 'student' and active) <> cardinality(v_students) then
    raise exception 'Neispravan izbor igrača';
  end if;
  if p_coach_id is not null and not exists (
    select 1 from public.players where id = p_coach_id and league_id = l.id and role = 'coach' and active
  ) then
    raise exception 'Neispravan izbor trenera';
  end if;

  v_all := case when p_coach_id is null then v_students else v_students || p_coach_id end;

  select lu.round_id into v_prev_round
  from public.lineups lu
  join public.rounds r on r.id = lu.round_id
  where lu.team_id = v_team.id and r.number < v_round.number
  order by r.number desc
  limit 1;

  if v_team.bank is null then
    v_available := l.budget;
  else
    if exists (select 1 from public.lineups where team_id = v_team.id and round_id = p_round_id) then
      v_base_round := p_round_id;
    else
      v_base_round := v_prev_round;
    end if;
    select v_team.bank + coalesce(sum(p.price), 0) into v_available
    from public.lineups lu
    join public.players p on p.id = lu.player_id
    where lu.team_id = v_team.id and lu.round_id = v_base_round;
  end if;

  select coalesce(sum(price), 0) into v_cost from public.players where id = any(v_all);
  if v_cost > v_available then
    raise exception 'Prekoračen budžet: tim košta %, a imate %', v_cost, v_available;
  end if;

  if v_prev_round is not null then
    select count(*) into v_transfers
    from unnest(v_students) x
    where x not in (
      select player_id from public.lineups
      where team_id = v_team.id and round_id = v_prev_round and slot <> 'coach'
    );
    if v_transfers > l.transfers_per_round then
      raise exception 'Dozvoljeno je % izmena po kolu, a pokušali ste %', l.transfers_per_round, v_transfers;
    end if;

    if l.coach_enabled then
      select player_id into v_prev_coach
      from public.lineups
      where team_id = v_team.id and round_id = v_prev_round and slot = 'coach';

      v_first_round_of_term :=
        v_round.number = (select min(number) from public.rounds where league_id = l.id and term_id = v_round.term_id);

      if v_prev_coach is not null and v_prev_coach is distinct from p_coach_id and not v_first_round_of_term then
        raise exception 'Trener se može promeniti samo u prvom kolu perioda';
      end if;
    end if;
  end if;

  delete from public.lineups where team_id = v_team.id and round_id = p_round_id;

  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  select v_team.id, p_round_id, x, 'starter', null, x = p_captain_id from unnest(p_starters) x;

  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  select v_team.id, p_round_id, t.x, 'bench', t.o::int, false
  from unnest(p_bench) with ordinality as t(x, o);

  if p_coach_id is not null then
    insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
    values (v_team.id, p_round_id, p_coach_id, 'coach', null, false);
  end if;

  update public.fantasy_teams set bank = v_available - v_cost where id = v_team.id;
end;
$$;


-- =====================================================================
-- Obračun kola (admin lige)
--   starteri: puni poeni, rezerve × bench_multiplier, kapiten × captain_multiplier
--   trener: prosek prisutnih igrača ('average') ili sopstveni rezultat ('manual')
--   cene: (poeni - price_baseline) × price_step, odsutan: absent_price_change, min price_min
-- =====================================================================
create or replace function public.score_round(p_round_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l              public.leagues;
  v_round        public.rounds;
  v_avg          numeric;
  v_team         uuid;
  v_points       numeric;
  v_captain      uuid;
  v_coach        uuid;
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then
    raise exception 'Kolo ne postoji';
  end if;
  if not public.is_league_admin(v_round.league_id) then
    raise exception 'Samo admin lige može da obračuna kolo';
  end if;
  select * into l from public.leagues where id = v_round.league_id;

  if v_round.deadline > now() then
    raise exception 'Rok za ovo kolo još nije prošao';
  end if;
  if exists (select 1 from public.rounds where league_id = l.id and number < v_round.number and status <> 'scored') then
    raise exception 'Prvo obračunajte prethodna kola';
  end if;
  if exists (select 1 from public.rounds where league_id = l.id and number > v_round.number and status = 'scored') then
    raise exception 'Ponovo se može obračunati samo poslednje obračunato kolo';
  end if;
  if not exists (select 1 from public.round_results where round_id = p_round_id) then
    raise exception 'Nema unetih rezultata za ovo kolo';
  end if;

  -- ponovni obračun: vrati cene, obriši poene
  update public.players p set price = pp.price_before
  from public.player_prices pp where pp.player_id = p.id and pp.round_id = p_round_id;
  delete from public.player_prices     where round_id = p_round_id;
  delete from public.team_round_scores where round_id = p_round_id;

  -- prenos postava iz prethodnog kola (samo timovi ove lige)
  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  select lu.team_id, p_round_id, lu.player_id, lu.slot, lu.bench_order, lu.is_captain
  from public.lineups lu
  join (
    select distinct on (l2.team_id) l2.team_id, l2.round_id
    from public.lineups l2
    join public.rounds r on r.id = l2.round_id
    where r.league_id = l.id and r.number < v_round.number
    order by l2.team_id, r.number desc
  ) last on last.team_id = lu.team_id and last.round_id = lu.round_id
  where not exists (select 1 from public.lineups x where x.team_id = lu.team_id and x.round_id = p_round_id);

  select coalesce(avg(rr.points), 0) into v_avg
  from public.round_results rr join public.players p on p.id = rr.player_id
  where rr.round_id = p_round_id and p.role = 'student' and not rr.absent;

  for v_team in select distinct team_id from public.lineups where round_id = p_round_id loop
    select coalesce(sum(rr.points), 0) into v_points
    from public.lineups lu join public.round_results rr on rr.round_id = p_round_id and rr.player_id = lu.player_id
    where lu.team_id = v_team and lu.round_id = p_round_id and lu.slot = 'starter';

    v_points := v_points + l.bench_multiplier * (
      select coalesce(sum(rr.points), 0)
      from public.lineups lu join public.round_results rr on rr.round_id = p_round_id and rr.player_id = lu.player_id
      where lu.team_id = v_team and lu.round_id = p_round_id and lu.slot = 'bench'
    );

    select player_id into v_captain from public.lineups
    where team_id = v_team and round_id = p_round_id and is_captain;
    v_points := v_points + (l.captain_multiplier - 1) * coalesce(
      (select points from public.round_results where round_id = p_round_id and player_id = v_captain), 0);

    v_coach := null;
    select player_id into v_coach from public.lineups
    where team_id = v_team and round_id = p_round_id and slot = 'coach';
    if v_coach is not null then
      if l.coach_points_mode = 'manual' then
        v_points := v_points + coalesce(
          (select points from public.round_results where round_id = p_round_id and player_id = v_coach), 0);
      else
        v_points := v_points + v_avg;
      end if;
    end if;

    insert into public.team_round_scores (team_id, round_id, points) values (v_team, p_round_id, round(v_points, 1));
  end loop;

  insert into public.player_prices (player_id, round_id, price_before, price_after)
  select p.id, p_round_id, p.price, greatest(least(p.price, l.price_min), round(p.price + chg.delta, 2))
  from public.players p
  left join public.round_results rr on rr.round_id = p_round_id and rr.player_id = p.id
  cross join lateral (
    select case
      when p.role = 'coach' and l.coach_points_mode = 'average' then (v_avg - l.price_baseline) * l.price_step
      when rr.absent then l.absent_price_change
      else (rr.points - l.price_baseline) * l.price_step
    end as delta
  ) chg
  where p.league_id = l.id and (
    (p.role = 'coach' and l.coach_points_mode = 'average' and p.active)
    or rr.player_id is not null
  );

  update public.players p set price = pp.price_after
  from public.player_prices pp where pp.player_id = p.id and pp.round_id = p_round_id;

  update public.rounds set status = 'scored' where id = p_round_id;
end;
$$;


-- =====================================================================
-- Prava izvršavanja
-- =====================================================================
revoke execute on function public.is_member(uuid)                 from public, anon;
revoke execute on function public.is_league_admin(uuid)           from public, anon;
revoke execute on function public.round_league(bigint)            from public, anon;
revoke execute on function public.team_league(uuid)               from public, anon;
revoke execute on function public.can_see_lineup(uuid, bigint)    from public, anon;
revoke execute on function public.create_league(text, text, text, text) from public, anon;
revoke execute on function public.league_preview(text)            from public, anon;
revoke execute on function public.join_league(text, text)         from public, anon;
revoke execute on function public.current_round_id(uuid)          from public, anon;
revoke execute on function public.save_lineup(bigint, uuid[], uuid[], uuid, uuid) from public, anon;
revoke execute on function public.score_round(bigint)             from public, anon;

grant execute on function public.is_member(uuid)                 to authenticated;
grant execute on function public.is_league_admin(uuid)           to authenticated;
grant execute on function public.round_league(bigint)            to authenticated;
grant execute on function public.team_league(uuid)               to authenticated;
grant execute on function public.can_see_lineup(uuid, bigint)    to authenticated;
grant execute on function public.create_league(text, text, text, text) to authenticated;
grant execute on function public.league_preview(text)            to authenticated;
grant execute on function public.join_league(text, text)         to authenticated;
grant execute on function public.current_round_id(uuid)          to authenticated;
grant execute on function public.save_lineup(bigint, uuid[], uuid[], uuid, uuid) to authenticated;
grant execute on function public.score_round(bigint)             to authenticated;
