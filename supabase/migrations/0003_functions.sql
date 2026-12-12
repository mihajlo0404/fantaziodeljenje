-- =====================================================================
-- 0003_functions.sql — trigger za registraciju, save_lineup, score_round
-- =====================================================================

-- ---------- Registracija: napravi profil i tim ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
                          split_part(new.email, '@', 1));
begin
  insert into public.profiles (id, display_name) values (new.id, v_name);
  insert into public.fantasy_teams (user_id, name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'team_name'), ''), 'Tim ' || v_name));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------- Tekuće kolo: prvo neobračunato kolo kome rok još nije prošao ----------
create or replace function public.current_round_id()
returns bigint
language sql stable security definer set search_path = ''
as $$
  select id from public.rounds
  where status = 'upcoming' and deadline > now()
  order by number
  limit 1;
$$;


-- ---------- Čuvanje tima (jedini način da korisnik menja svoju postavu) ----------
create or replace function public.save_lineup(
  p_round_id   bigint,
  p_starters   uuid[],
  p_bench      uuid[],
  p_coach_id   uuid,
  p_captain_id uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s              public.settings;
  v_team         public.fantasy_teams;
  v_round        public.rounds;
  v_students     uuid[];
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

  select * into s from public.settings where id = 1;

  select * into v_team from public.fantasy_teams where user_id = auth.uid() for update;
  if not found then
    raise exception 'Nemate tim';
  end if;

  select * into v_round from public.rounds where id = p_round_id;
  if not found then
    raise exception 'Kolo ne postoji';
  end if;
  if public.current_round_id() is distinct from p_round_id then
    raise exception 'Tim se može menjati samo za tekuće kolo, pre roka';
  end if;

  -- Broj igrača
  p_starters := coalesce(p_starters, '{}');
  p_bench    := coalesce(p_bench, '{}');
  if cardinality(p_starters) <> s.starters_count then
    raise exception 'Startna postava mora imati % igrača', s.starters_count;
  end if;
  if cardinality(p_bench) <> s.bench_count then
    raise exception 'Klupa mora imati % igrača', s.bench_count;
  end if;
  if p_coach_id is null then
    raise exception 'Morate izabrati trenera';
  end if;

  v_students := p_starters || p_bench;
  if (select count(distinct x) from unnest(v_students) x) <> cardinality(v_students) then
    raise exception 'Isti učenik ne može biti izabran dva puta';
  end if;
  if p_captain_id is null or not (p_captain_id = any(p_starters)) then
    raise exception 'Kapiten mora biti iz startne postave';
  end if;

  -- Ispravnost izbora
  if (select count(*) from public.players
      where id = any(v_students) and role = 'student' and active) <> cardinality(v_students) then
    raise exception 'Neispravan izbor učenika';
  end if;
  if not exists (select 1 from public.players where id = p_coach_id and role = 'coach' and active) then
    raise exception 'Neispravan izbor trenera';
  end if;

  -- Poslednja postava iz nekog ranijeg kola
  select l.round_id into v_prev_round
  from public.lineups l
  join public.rounds r on r.id = l.round_id
  where l.team_id = v_team.id and r.number < v_round.number
  order by r.number desc
  limit 1;

  -- Krediti: banka + trenutna vrednost tima koji se "prodaje"
  if v_team.bank is null then
    v_available := s.budget;
  else
    if exists (select 1 from public.lineups where team_id = v_team.id and round_id = p_round_id) then
      v_base_round := p_round_id;      -- menja već sačuvanu postavu za ovo kolo
    else
      v_base_round := v_prev_round;
    end if;
    select v_team.bank + coalesce(sum(p.price), 0) into v_available
    from public.lineups l
    join public.players p on p.id = l.player_id
    where l.team_id = v_team.id and l.round_id = v_base_round;
  end if;

  select sum(price) into v_cost
  from public.players
  where id = any(v_students || p_coach_id);

  if v_cost > v_available then
    raise exception 'Prekoračen budžet: tim košta %, a imate %', v_cost, v_available;
  end if;

  -- Izmene i trener (ne važi za prvo slaganje tima)
  if v_prev_round is not null then
    select count(*) into v_transfers
    from unnest(v_students) x
    where x not in (
      select player_id from public.lineups
      where team_id = v_team.id and round_id = v_prev_round and slot <> 'coach'
    );
    if v_transfers > s.transfers_per_round then
      raise exception 'Dozvoljeno je % izmena po kolu, a pokušali ste %', s.transfers_per_round, v_transfers;
    end if;

    select player_id into v_prev_coach
    from public.lineups
    where team_id = v_team.id and round_id = v_prev_round and slot = 'coach';

    v_first_round_of_term :=
      v_round.number = (select min(number) from public.rounds where term_id = v_round.term_id);

    if v_prev_coach is distinct from p_coach_id and not v_first_round_of_term then
      raise exception 'Trener se može promeniti samo u prvom kolu tromesečja';
    end if;
  end if;

  -- Upis
  delete from public.lineups where team_id = v_team.id and round_id = p_round_id;

  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  select v_team.id, p_round_id, x, 'starter', null, x = p_captain_id
  from unnest(p_starters) x;

  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  select v_team.id, p_round_id, t.x, 'bench', t.o::int, false
  from unnest(p_bench) with ordinality as t(x, o);

  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  values (v_team.id, p_round_id, p_coach_id, 'coach', null, false);

  update public.fantasy_teams set bank = v_available - v_cost where id = v_team.id;
end;
$$;


-- ---------- Obračun kola (samo admin) ----------
-- 1) postave koje nisu menjane prenose se iz prethodnog kola
-- 2) poeni: starteri puni poeni, klupa × bench_multiplier (nema zamena);
--    kapiten x captain_multiplier (ako je igrao); trener = prosek poena prisutnih učenika
-- 3) cene: prisutan  -> (poeni - price_baseline) * price_step
--          odsutan   -> absent_price_change
--          trener    -> (prosek - price_baseline) * price_step
--    cena ne pada ispod price_min
-- Može se pokrenuti ponovo za POSLEDNJE obračunato kolo (posle ispravke rezultata).
create or replace function public.score_round(p_round_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s              public.settings;
  v_round        public.rounds;
  v_coach_points numeric;
  v_team         uuid;
  v_playing      uuid[];
  v_points       numeric;
  v_captain      uuid;
begin
  if not public.is_admin() then
    raise exception 'Samo admin može da obračuna kolo';
  end if;

  select * into s from public.settings where id = 1;
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then
    raise exception 'Kolo ne postoji';
  end if;
  if v_round.deadline > now() then
    raise exception 'Rok za ovo kolo još nije prošao';
  end if;
  if exists (select 1 from public.rounds where number < v_round.number and status <> 'scored') then
    raise exception 'Prvo obračunajte prethodna kola';
  end if;
  if exists (select 1 from public.rounds where number > v_round.number and status = 'scored') then
    raise exception 'Ponovo se može obračunati samo poslednje obračunato kolo';
  end if;
  if not exists (select 1 from public.round_results where round_id = p_round_id) then
    raise exception 'Nema unetih rezultata za ovo kolo';
  end if;

  -- Ako je kolo već obračunato: vrati cene i obriši stare poene
  update public.players p
  set price = pp.price_before
  from public.player_prices pp
  where pp.player_id = p.id and pp.round_id = p_round_id;
  delete from public.player_prices     where round_id = p_round_id;
  delete from public.team_round_scores where round_id = p_round_id;

  -- 1) Prenos postava
  insert into public.lineups (team_id, round_id, player_id, slot, bench_order, is_captain)
  select l.team_id, p_round_id, l.player_id, l.slot, l.bench_order, l.is_captain
  from public.lineups l
  join (
    select distinct on (l2.team_id) l2.team_id, l2.round_id
    from public.lineups l2
    join public.rounds r on r.id = l2.round_id
    where r.number < v_round.number
    order by l2.team_id, r.number desc
  ) last on last.team_id = l.team_id and last.round_id = l.round_id
  where not exists (
    select 1 from public.lineups x where x.team_id = l.team_id and x.round_id = p_round_id
  );

  -- 2) Poeni trenera = prosek prisutnih učenika
  select coalesce(avg(rr.points), 0) into v_coach_points
  from public.round_results rr
  join public.players p on p.id = rr.player_id
  where rr.round_id = p_round_id and p.role = 'student' and not rr.absent;

  for v_team in
    select distinct team_id from public.lineups where round_id = p_round_id
  loop
    -- starteri: puni poeni; odsutan = 0
    select coalesce(array_agg(l.player_id), '{}') into v_playing
    from public.lineups l
    where l.team_id = v_team and l.round_id = p_round_id and l.slot = 'starter';

    select coalesce(sum(points), 0) into v_points
    from public.round_results
    where round_id = p_round_id and player_id = any(v_playing);

    -- klupa: bench_multiplier × poeni (nema zamena sa starterima)
    v_points := v_points + s.bench_multiplier * (
      select coalesce(sum(rr.points), 0)
      from public.lineups l
      join public.round_results rr on rr.round_id = p_round_id and rr.player_id = l.player_id
      where l.team_id = v_team and l.round_id = p_round_id and l.slot = 'bench'
    );

    -- kapiten
    select player_id into v_captain
    from public.lineups where team_id = v_team and round_id = p_round_id and is_captain;
    if v_captain = any(v_playing) then
      v_points := v_points + (s.captain_multiplier - 1) * (
        select points from public.round_results where round_id = p_round_id and player_id = v_captain
      );
    end if;

    -- trener
    if exists (select 1 from public.lineups where team_id = v_team and round_id = p_round_id and slot = 'coach') then
      v_points := v_points + v_coach_points;
    end if;

    insert into public.team_round_scores (team_id, round_id, points)
    values (v_team, p_round_id, round(v_points, 1));
  end loop;

  -- 3) Cene
  insert into public.player_prices (player_id, round_id, price_before, price_after)
  select p.id, p_round_id, p.price,
         greatest(least(p.price, s.price_min), round(p.price + chg.delta, 2))
  from public.players p
  left join public.round_results rr on rr.round_id = p_round_id and rr.player_id = p.id
  cross join lateral (
    select case
      when p.role = 'coach' then (v_coach_points - s.price_baseline) * s.price_step
      when rr.absent        then s.absent_price_change
      else (rr.points - s.price_baseline) * s.price_step
    end as delta
  ) chg
  where (p.role = 'coach' and p.active) or (p.role = 'student' and rr.player_id is not null);

  update public.players p
  set price = pp.price_after
  from public.player_prices pp
  where pp.player_id = p.id and pp.round_id = p_round_id;

  update public.rounds set status = 'scored' where id = p_round_id;
end;
$$;


-- ---------- Prava izvršavanja ----------
revoke execute on function public.current_round_id()                         from public, anon;
revoke execute on function public.save_lineup(bigint, uuid[], uuid[], uuid, uuid) from public, anon;
revoke execute on function public.score_round(bigint)                        from public, anon;
revoke execute on function public.handle_new_user()                          from public, anon, authenticated;
grant  execute on function public.current_round_id()                         to authenticated;
grant  execute on function public.save_lineup(bigint, uuid[], uuid[], uuid, uuid) to authenticated;
grant  execute on function public.score_round(bigint)                        to authenticated;
