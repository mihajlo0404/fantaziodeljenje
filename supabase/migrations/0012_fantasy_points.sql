-- =====================================================================
-- 0012: fantazi poeni (kao Evroliga Fantazi) i nova procena na katedri
--
-- 1) Rezultat (npr. kontrolni 0–100) se pretvara u FANTAZI POENE:
--      x  = (rezultat − points_min) / (points_max − points_min)      (0 … 1)
--      FP = fp_min + (fp_max − fp_min) × x^fp_curve
--    Podrazumevano fp_min = −5, fp_max = 30, fp_curve ≈ 1.82
--    → 100% = 30, 90% ≈ 24, 65% ≈ 11, 50% ≈ 5, ispod ~34% ide u minus.
--    Timovi dobijaju fantazi poene, a cene se menjaju po Evroliga formuli:
--      promena = (FP − 1.1 × cena) / 25            (trener: (FP − cena) / 40)
--    → igrač „drži“ cenu kad donese oko 1.1 × svoja cena poena.
--    Košarka (PIR) ostaje 1:1 (fp_min = points_min, fp_max = points_max, kriva 1).
--
-- 2) Procena proseka na katedri: što bliže, to više poena.
--      pogodiš tačno           → prediction_max (25)
--      ispod proseka za d      → prediction_max × (1 − d / prediction_window)²
--      preceniš (iznad proseka) → 0
--    0–100, prozor 25: tačno 25 · −1 → 23 · −2.5 → 20.3 · −5 → 16 · −10 → 9 · −15 → 4 · −20 → 1
--
-- Pokrenuti posle 0011.
-- =====================================================================

alter table public.leagues
  add column if not exists fp_min            numeric(6,1) not null default -5,
  add column if not exists fp_max            numeric(6,1) not null default 30,
  add column if not exists fp_curve          numeric(5,2) not null default 1.82 check (fp_curve > 0 and fp_curve <= 6),
  add column if not exists prediction_max    numeric(6,1) not null default 25 check (prediction_max >= 0),
  add column if not exists prediction_window numeric(7,2) not null default 25 check (prediction_window > 0);

-- nove podrazumevane vrednosti: Evroliga formula, cene od 4
alter table public.leagues alter column price_offset        set default 0;
alter table public.leagues alter column price_k             set default 1.1;
alter table public.leagues alter column price_divisor       set default 25;
alter table public.leagues alter column coach_price_offset  set default 0;
alter table public.leagues alter column coach_price_k       set default 1;
alter table public.leagues alter column coach_price_divisor set default 40;
alter table public.leagues alter column price_min           set default 4;

-- postojeće lige prelaze na fantazi poene
update public.leagues set
  fp_min = -5, fp_max = 30, fp_curve = 1.82,
  price_offset = 0, price_k = 1.1, price_divisor = 25,
  coach_price_offset = 0, coach_price_k = 1, coach_price_divisor = 40,
  price_min = 4,
  prediction_max = 25,
  prediction_window = greatest(round(0.25 * (points_max - points_min), 2), 0.1)
where theme <> 'basketball';

update public.leagues set
  fp_min = points_min, fp_max = points_max, fp_curve = 1,
  prediction_max = 25,
  prediction_window = greatest(round(0.25 * (points_max - points_min), 2), 0.1)
where theme = 'basketball';

-- ---------- rezultat → fantazi poeni ----------
create or replace function public.fp_calc(
  p_raw numeric, p_min numeric, p_max numeric, p_fmin numeric, p_fmax numeric, p_curve numeric
) returns numeric language sql immutable set search_path = '' as $$
  select round(case
    when p_max <= p_min then p_raw
    when p_raw < p_min then p_fmin + (p_fmax - p_fmin) * ((p_raw - p_min) / (p_max - p_min))
    else p_fmin + (p_fmax - p_fmin) * power((p_raw - p_min) / (p_max - p_min), p_curve)
  end, 1)
$$;

alter table public.round_results add column if not exists fp numeric(6,1);

-- provera rezultata + upis fantazi poena
create or replace function public.check_round_result()
returns trigger language plpgsql set search_path = '' as $$
declare
  l public.leagues;
  v_player_league uuid;
begin
  select lg.* into l from public.leagues lg join public.rounds r on r.league_id = lg.id where r.id = new.round_id;
  if tg_op = 'INSERT' or new.points is distinct from old.points or new.absent is distinct from old.absent
     or new.player_id is distinct from old.player_id then
    select league_id into v_player_league from public.players where id = new.player_id;
    if v_player_league is distinct from l.id then
      raise exception 'Igrač nije iz ove lige';
    end if;
    if not new.absent and (new.points < l.points_min or new.points > l.points_max) then
      raise exception 'Poeni moraju biti između % i %', l.points_min, l.points_max;
    end if;
  end if;
  new.fp := case when new.absent then 0
                 else public.fp_calc(new.points, l.points_min, l.points_max, l.fp_min, l.fp_max, l.fp_curve) end;
  return new;
end;
$$;

-- popuni fp za postojeće rezultate (okida trigger iznad)
update public.round_results set fp = null;

-- ---------- statistika: prosek fantazi poena ----------
create or replace function public.player_stats(p_league uuid)
returns table (player_id uuid, avg_points numeric, games int, picked int, teams int)
language sql stable security definer set search_path = '' as $$
  with lr as (
    select id, number from public.rounds
    where league_id = p_league and deadline <= now()
    order by number desc limit 1
  ),
  last_lineup as (
    select distinct on (lu.team_id) lu.team_id, lu.round_id
    from public.lineups lu
    join public.rounds r on r.id = lu.round_id
    cross join lr
    where r.league_id = p_league and r.number <= lr.number
    order by lu.team_id, r.number desc
  ),
  picks as (
    select lu.player_id, count(distinct lu.team_id)::int as c
    from public.lineups lu
    join last_lineup ll on ll.team_id = lu.team_id and ll.round_id = lu.round_id
    group by lu.player_id
  ),
  tot as (select count(*)::int as n from last_lineup),
  res as (
    select rr.player_id,
           round(avg(coalesce(rr.fp, rr.points)) filter (where not rr.absent), 1) as a,
           (count(*) filter (where not rr.absent))::int as g
    from public.round_results rr
    join public.rounds r on r.id = rr.round_id
    where r.league_id = p_league and r.status = 'scored'
    group by rr.player_id
  )
  select p.id, res.a, coalesce(res.g, 0), coalesce(picks.c, 0), tot.n
  from public.players p
  cross join tot
  left join res on res.player_id = p.id
  left join picks on picks.player_id = p.id
  where p.league_id = p_league and (public.is_member(p_league) or public.is_admin());
$$;

-- ---------- obračun kola ----------
create or replace function public.score_round(p_round_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l              public.leagues;
  v_round        public.rounds;
  v_avg          numeric;  -- prosek rezultata (za procenu na katedri)
  v_avg_fp       numeric;  -- prosek fantazi poena (za trenera „prosek“)
  v_team         uuid;
  v_points       numeric;
  v_captain      uuid;
  v_coach        uuid;
  v_pred         numeric;
  v_pred_pts     numeric;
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

  -- fantazi poeni po trenutnim pravilima lige
  update public.round_results set fp = null where round_id = p_round_id;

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

  select coalesce(avg(rr.points), 0), coalesce(avg(rr.fp), 0) into v_avg, v_avg_fp
  from public.round_results rr join public.players p on p.id = rr.player_id
  where rr.round_id = p_round_id and p.role = 'student' and not rr.absent;

  for v_team in
    select team_id from public.lineups where round_id = p_round_id
    union
    select team_id from public.predictions where round_id = p_round_id
  loop
    select coalesce(sum(rr.fp), 0) into v_points
    from public.lineups lu join public.round_results rr on rr.round_id = p_round_id and rr.player_id = lu.player_id
    where lu.team_id = v_team and lu.round_id = p_round_id and lu.slot = 'starter';

    v_points := v_points + l.bench_multiplier * (
      select coalesce(sum(rr.fp), 0)
      from public.lineups lu join public.round_results rr on rr.round_id = p_round_id and rr.player_id = lu.player_id
      where lu.team_id = v_team and lu.round_id = p_round_id and lu.slot = 'bench'
    );

    select player_id into v_captain from public.lineups
    where team_id = v_team and round_id = p_round_id and is_captain;
    v_points := v_points + (l.captain_multiplier - 1) * coalesce(
      (select fp from public.round_results where round_id = p_round_id and player_id = v_captain), 0);

    v_coach := null;
    select player_id into v_coach from public.lineups
    where team_id = v_team and round_id = p_round_id and slot = 'coach';
    if v_coach is not null and l.coach_enabled then
      if l.coach_points_mode = 'manual' then
        v_points := v_points + coalesce(
          (select fp from public.round_results where round_id = p_round_id and player_id = v_coach), 0);
      else
        v_points := v_points + v_avg_fp;
      end if;
    end if;

    -- procena proseka: tačno = prediction_max, što dalje ispod to manje, iznad proseka = 0
    v_pred_pts := 0;
    if l.prediction_enabled then
      select value into v_pred from public.predictions where team_id = v_team and round_id = p_round_id;
      if v_pred is not null and v_pred <= round(v_avg, 1) then
        v_pred_pts := l.prediction_max * power(greatest(0, 1 - (round(v_avg, 1) - v_pred) / l.prediction_window), 2);
      end if;
    end if;
    v_points := v_points + v_pred_pts;

    insert into public.team_round_scores (team_id, round_id, points, prediction_points)
    values (v_team, p_round_id, round(v_points, 1), round(v_pred_pts, 1));
  end loop;

  -- Evroliga Fantazi:
  --   igrač:  promena = (FP − price_offset − price_k × cena) / price_divisor              (0, 1.1, 25)
  --   trener: promena = (FP − coach_price_offset − coach_price_k × cena) / coach_price_divisor (0, 1, 40)
  --   zaokruženo na 0.1; odsutan: absent_price_change; cena ne pada ispod price_min
  insert into public.player_prices (player_id, round_id, price_before, price_after)
  select p.id, p_round_id, p.price, greatest(least(p.price, l.price_min), p.price + chg.delta)
  from public.players p
  left join public.round_results rr on rr.round_id = p_round_id and rr.player_id = p.id
  cross join lateral (
    select case
      when p.role = 'coach' and l.coach_points_mode = 'average'
        then floor((v_avg_fp - l.coach_price_offset - l.coach_price_k * p.price) / l.coach_price_divisor * 10 + 0.5) / 10
      when rr.absent then l.absent_price_change
      when p.role = 'coach'
        then floor((rr.fp - l.coach_price_offset - l.coach_price_k * p.price) / l.coach_price_divisor * 10 + 0.5) / 10
      else floor((rr.fp - l.price_offset - l.price_k * p.price) / l.price_divisor * 10 + 0.5) / 10
    end as delta
  ) chg
  where p.league_id = l.id and (
    (p.role = 'coach' and l.coach_enabled and l.coach_points_mode = 'average' and p.active)
    or (rr.player_id is not null and (p.role = 'student' or l.coach_enabled))
  );

  update public.players p set price = pp.price_after
  from public.player_prices pp where pp.player_id = p.id and pp.round_id = p_round_id;

  update public.rounds set status = 'scored' where id = p_round_id;
end;
$$;
