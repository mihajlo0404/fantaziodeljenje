-- =====================================================================
-- 0015: promena budžeta važi i za timove koji su već sačuvani
--
-- Sačuvan tim pamti „banku“ (budžet − vrednost tima u trenutku čuvanja).
-- Do sada promena budžeta u pravilima nije menjala banku, pa su postojeći
-- timovi i dalje računali sa starim budžetom (npr. 60 umesto 66).
-- Sada: budžet 60 → 66 dodaje +6 kredita u banku svakom timu (66 → 60 oduzima 6).
-- Pokrenuti posle 0014.
-- =====================================================================

create or replace function public.apply_budget_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.budget is distinct from old.budget then
    update public.fantasy_teams
    set bank = bank + (new.budget - old.budget)
    where league_id = new.id and bank is not null;
  end if;
  return new;
end;
$$;

drop trigger if exists leagues_budget_change on public.leagues;
create trigger leagues_budget_change after update of budget on public.leagues
  for each row execute function public.apply_budget_change();

-- ---------------------------------------------------------------------
-- Jednokratna ispravka za lige gde je budžet već promenjen ranije:
-- odkomentariši i upiši stari budžet i ID lige, pa pokreni samo taj deo.
--   update public.fantasy_teams
--   set bank = bank + (66 - 60)          -- (novi budžet − stari budžet)
--   where league_id = 'ID-LIGE' and bank is not null;
-- Lakše: u Upravljanje → Pravila vrati budžet na 60, sačuvaj, pa stavi 66 i sačuvaj.
-- ---------------------------------------------------------------------
