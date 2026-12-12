-- =====================================================================
-- 0006: promena cena po formuli Evroliga Fantazi
--   igrač:  (poeni − k × cena) / d       košarka (PIR): k = 1.1, d = 25
--   trener: (poeni − kT × cena) / dT     košarka:       kT = 1,  dT = 40
-- Za druge teme ista formula, samo skalirana na njihove poene
-- (npr. kontrolni 0–100 ≈ 6 poena po kreditu → k = 6.6, d = 150, kT = 6, dT = 240).
-- Pokrenuti posle 0005.
-- =====================================================================

alter table public.leagues
  add column if not exists price_k             numeric(7,3) not null default 6.6  check (price_k >= 0),
  add column if not exists price_divisor       numeric(8,2) not null default 150  check (price_divisor > 0),
  add column if not exists coach_price_k       numeric(7,3) not null default 6    check (coach_price_k >= 0),
  add column if not exists coach_price_divisor numeric(8,2) not null default 240  check (coach_price_divisor > 0);

-- postojeće lige: koliko poena teme vredi jedan kredit
with r as (
  select id, case theme
    when 'basketball' then 1
    when 'football'   then 0.65
    when 'esports'    then 1.5
    when 'cooking'    then 3
    when 'chess'      then 0.15
    else 6
  end::numeric as r
  from public.leagues
)
update public.leagues l set
  price_k             = round(1.1 * r.r, 3),
  price_divisor       = round(25 * r.r, 2),
  coach_price_k       = r.r,
  coach_price_divisor = round(40 * r.r, 2)
from r where r.id = l.id;

alter table public.leagues drop column if exists price_baseline;
alter table public.leagues drop column if exists price_step;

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

  -- Formula kao u Evroliga Fantazi:
  --   igrač:  promena = (poeni − price_k × cena) / price_divisor            (košarka: 1.1 i 25)
  --   trener: promena = (poeni − coach_price_k × cena) / coach_price_divisor (košarka: 1 i 40)
  --   zaokruženo na 0.1 (polovina naviše); odsutan: absent_price_change; cena ne pada ispod price_min
  insert into public.player_prices (player_id, round_id, price_before, price_after)
  select p.id, p_round_id, p.price, greatest(least(p.price, l.price_min), p.price + chg.delta)
  from public.players p
  left join public.round_results rr on rr.round_id = p_round_id and rr.player_id = p.id
  cross join lateral (
    select case
      when p.role = 'coach' and l.coach_points_mode = 'average'
        then floor((v_avg - l.coach_price_k * p.price) / l.coach_price_divisor * 10 + 0.5) / 10
      when rr.absent then l.absent_price_change
      when p.role = 'coach'
        then floor((rr.points - l.coach_price_k * p.price) / l.coach_price_divisor * 10 + 0.5) / 10
      else floor((rr.points - l.price_k * p.price) / l.price_divisor * 10 + 0.5) / 10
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
