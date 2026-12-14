-- =====================================================================
-- 0018: bez perioda (tromesečja)
--   * Kola više ne pripadaju periodu (term_id može biti prazan).
--   * Trener se može menjati u bilo kom kolu (nema više zaključavanja
--     po periodu).
-- Pokrenuti posle 0017.
-- =====================================================================

alter table public.rounds alter column term_id drop not null;

-- provera lige važi samo ako je period zadat
create or replace function public.check_round_term()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.term_id is not null
     and (select league_id from public.terms where id = new.term_id) is distinct from new.league_id then
    raise exception 'Period nije iz ove lige';
  end if;
  return new;
end;
$$;

-- čuvanje tima: raspoloživo = slobodni krediti + trenutna vrednost prethodnog tima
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

  -- slobodni krediti (banka) + trenutna vrednost tima koji se „prodaje“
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
