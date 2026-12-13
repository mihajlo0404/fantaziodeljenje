-- =====================================================================
-- 0014: krediti se najviše razlikuju tamo gde su rezultati najčešći (60–90)
--
-- Rezultat → fantazi poeni (FP) je sada izlomljena linija kroz 4 tačke:
--   najgori rezultat (0)      → fp_min (−5)
--   cheap_result (55)         → 1.1 × cheap_price (4)  = 4.4 FP  → igrač sa ~55 drži cenu 4
--   top_result   (90)         → 1.1 × top_price  (17)  = 18.7 FP → igrač sa ~90 drži cenu 17
--   najbolji rezultat (100)   → fp_max (30)
-- 0–100: 0 → −5 · 30 → 0.1 · 55 → 4.4 · 60 → 6.4 · 70 → 10.5 · 80 → 14.6 · 90 → 18.7 · 95 → 24.4 · 100 → 30
-- Cena i dalje po Evroliga formuli: (FP − 1.1 × cena) / 25.
-- fp_curve se više ne koristi.
-- Pokrenuti posle 0013.
-- =====================================================================

alter table public.leagues
  add column if not exists cheap_result numeric(7,2) not null default 55,
  add column if not exists top_result   numeric(7,2) not null default 90,
  add column if not exists cheap_price  numeric(6,2) not null default 4  check (cheap_price > 0),
  add column if not exists top_price    numeric(6,2) not null default 17 check (top_price > 0);

-- postojeće lige: najjeftiniji ~55% raspona, najbolji ~90%
update public.leagues set
  cheap_result = round(points_min + 0.55 * (points_max - points_min), 1),
  top_result   = round(points_min + 0.90 * (points_max - points_min), 1),
  cheap_price  = 4,
  top_price    = 17,
  fp_min = -5,
  fp_max = 30
where theme <> 'basketball';

-- košarka: indeks korisnosti je već FP (1:1) – tačke leže na pravoj y = x
update public.leagues set
  fp_min = points_min,
  fp_max = points_max,
  cheap_price = 4,
  top_price = 17,
  cheap_result = round(price_offset + price_k * 4, 1),
  top_result   = round(price_offset + price_k * 17, 1)
where theme = 'basketball';

-- ---------- rezultat → fantazi poeni (izlomljena linija) ----------
drop function if exists public.fp_calc(numeric, numeric, numeric, numeric, numeric, numeric);

create or replace function public.fp_calc(
  p_raw numeric, p_min numeric, p_max numeric, p_fmin numeric, p_fmax numeric,
  p_cheap numeric, p_cheap_fp numeric, p_top numeric, p_top_fp numeric
) returns numeric language sql immutable set search_path = '' as $$
  select round(case
    when p_max <= p_min then p_raw
    -- tačke u pogrešnom redosledu → ravna linija od najgoreg do najboljeg
    when not (p_min < p_cheap and p_cheap < p_top and p_top < p_max)
      then p_fmin + (p_fmax - p_fmin) * (p_raw - p_min) / (p_max - p_min)
    when p_raw <= p_cheap then p_fmin + (p_cheap_fp - p_fmin) * (p_raw - p_min) / (p_cheap - p_min)
    when p_raw <= p_top   then p_cheap_fp + (p_top_fp - p_cheap_fp) * (p_raw - p_cheap) / (p_top - p_cheap)
    else p_top_fp + (p_fmax - p_top_fp) * (p_raw - p_top) / (p_max - p_top)
  end, 1)
$$;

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
                 else public.fp_calc(
                   new.points, l.points_min, l.points_max, l.fp_min, l.fp_max,
                   l.cheap_result, l.price_offset + l.price_k * l.cheap_price,
                   l.top_result,   l.price_offset + l.price_k * l.top_price) end;
  return new;
end;
$$;

-- preračunaj fp za sve rezultate (okida trigger iznad)
update public.round_results set fp = null;
