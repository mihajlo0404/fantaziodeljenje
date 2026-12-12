-- =====================================================================
-- 0008: statistika igrača za sortiranje
--   avg_points – prosek poena u obračunatim kolima (samo kad je učestvovao)
--   picked / teams – koliko timova ga ima u poslednjem kolu kome je prošao rok
-- Otkriva samo zbirne brojeve, ne i čiji je koji tim. Pokrenuti posle 0007.
-- =====================================================================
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
           round(avg(rr.points) filter (where not rr.absent), 1) as a,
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

revoke execute on function public.player_stats(uuid) from public, anon;
grant execute on function public.player_stats(uuid) to authenticated;
