-- =====================================================================
-- 0004_bench_multiplier.sql
-- Samo ako si 0001 pokrenuo PRE nego što je dodat bench_multiplier.
-- Bezbedno je pokrenuti i inače (ne radi ništa ako kolona već postoji).
-- Posle ovoga ponovo pokreni 0003_functions.sql.
-- =====================================================================
alter table public.settings
  add column if not exists bench_multiplier numeric(4,2) not null default 0.5
  check (bench_multiplier >= 0);
