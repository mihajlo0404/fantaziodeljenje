-- =====================================================================
-- 0002_rls.sql — RLS policies
-- Pravilo: svi ulogovani čitaju javne podatke, korisnik menja samo svoje,
-- admin menja sve. Postave timova (lineups) vidi samo vlasnik i admin.
-- =====================================================================

-- Pomoćna funkcija: da li je trenutni korisnik admin?
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;

alter table public.profiles          enable row level security;
alter table public.settings          enable row level security;
alter table public.terms             enable row level security;
alter table public.players           enable row level security;
alter table public.rounds            enable row level security;
alter table public.round_results     enable row level security;
alter table public.player_prices     enable row level security;
alter table public.fantasy_teams     enable row level security;
alter table public.lineups           enable row level security;
alter table public.team_round_scores enable row level security;

-- ---------- profiles ----------
create policy "profiles: ulogovani čitaju"
  on public.profiles for select to authenticated using (true);
create policy "profiles: svoj red ili admin menja"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));
create policy "profiles: admin briše"
  on public.profiles for delete to authenticated using ((select public.is_admin()));
-- INSERT radi samo trigger handle_new_user (security definer).

-- ---------- Tabele kojima upravlja samo admin, a čitaju svi ----------
create policy "settings: ulogovani čitaju"  on public.settings for select to authenticated using (true);
create policy "settings: admin menja"       on public.settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "terms: ulogovani čitaju"     on public.terms for select to authenticated using (true);
create policy "terms: admin menja"          on public.terms for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "players: ulogovani čitaju"   on public.players for select to authenticated using (true);
create policy "players: admin menja"        on public.players for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "rounds: ulogovani čitaju"    on public.rounds for select to authenticated using (true);
create policy "rounds: admin menja"         on public.rounds for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "round_results: ulogovani čitaju" on public.round_results for select to authenticated using (true);
create policy "round_results: admin menja"      on public.round_results for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "player_prices: ulogovani čitaju" on public.player_prices for select to authenticated using (true);
create policy "player_prices: admin menja"      on public.player_prices for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "team_round_scores: ulogovani čitaju" on public.team_round_scores for select to authenticated using (true);
create policy "team_round_scores: admin menja"      on public.team_round_scores for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- fantasy_teams ----------
-- Nazivi timova su javni (rang-lista); sastav tima nije.
create policy "fantasy_teams: ulogovani čitaju"
  on public.fantasy_teams for select to authenticated using (true);
create policy "fantasy_teams: vlasnik ili admin menja"
  on public.fantasy_teams for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "fantasy_teams: admin briše"
  on public.fantasy_teams for delete to authenticated using ((select public.is_admin()));

-- ---------- lineups (SKRIVENO: samo vlasnik i admin) ----------
create policy "lineups: vlasnik ili admin čita"
  on public.lineups for select to authenticated
  using (
    (select public.is_admin())
    or team_id in (select id from public.fantasy_teams where user_id = (select auth.uid()))
  );
create policy "lineups: admin menja"
  on public.lineups for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
-- Korisnik menja SVOJU postavu isključivo kroz rpc save_lineup(),
-- koja proverava rok, budžet, broj izmena i trenera.

-- ---------- Zaštićene kolone ----------
-- Korisnik ne sme sam sebi da da admina, niti da menja svoje kredite / vlasnika tima.
-- (Funkcije sa security definer rade kao vlasnik baze, pa ih ovo ne blokira.)
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin()
     and new.is_admin is distinct from old.is_admin then
    raise exception 'Nemate pravo da menjate admin status';
  end if;
  return new;
end;
$$;

create or replace function public.protect_team_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin()
     and (new.bank is distinct from old.bank or new.user_id is distinct from old.user_id) then
    raise exception 'Nemate pravo da menjate kredite ili vlasnika tima';
  end if;
  return new;
end;
$$;

create trigger profiles_protect      before update on public.profiles
  for each row execute function public.protect_profile_columns();
create trigger fantasy_teams_protect before update on public.fantasy_teams
  for each row execute function public.protect_team_columns();
