-- =====================================================================
-- 0016: krediti = budžet − vrednost tima
--   Nema više „banke“ koja se pamti po timu: preostali krediti su uvek
--   budžet lige − zbir trenutnih cena igrača u timu. Promena budžeta u
--   pravilima odmah važi za sve. Poništava trigger iz 0015.
-- Pokrenuti posle 0015.
-- =====================================================================

drop trigger if exists leagues_budget_change on public.leagues;
drop function if exists public.apply_budget_change();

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

  -- krediti su uvek: budžet − vrednost tima (po trenutnim cenama)
  v_available := l.budget;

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

  update public.fantasy_teams set bank = l.budget - v_cost where id = v_team.id;
end;
$$;
