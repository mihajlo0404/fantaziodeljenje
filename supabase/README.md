# Baza – podešavanje

U Supabase → **SQL Editor** pokreni redom (svaki fajl jednom):

1. `migrations/0001_schema.sql`
2. `migrations/0002_rls.sql`
3. `migrations/0003_functions.sql`
4. `migrations/0004_bench_multiplier.sql` – samo ako si 0001 pokrenuo pre nego što je dodat `bench_multiplier`
5. `migrations/0005_multi_league.sql` – **više liga** (svako pravi svoju ligu, poziva prijatelje kodom)
6. `migrations/0006_price_formula.sql` – promena cena po formuli Evroliga Fantazi
7. `migrations/0007_price_offset.sql` – pomeraj u formuli (cene se više razlikuju)
8. `migrations/0008_player_stats.sql` – prosek poena i popularnost igrača (za sortiranje)
9. `migrations/0009_predictions.sql` – prognoza proseka
10. `migrations/0010_katedra_prediction.sql` – učionica bez nastavnika, procena se upisuje na katedri
11. `migrations/0011_external_fantasies.sql` – stranica „Sve fantazi“ (FPL, NBA, Evroliga, F1, UCL)
12. `migrations/0012_fantasy_points.sql` – fantazi poeni kao Evroliga (−5 do 30), cene 4–16, katedra: što bliže to više
13. `migrations/0013_katedra_linear.sql` – katedra: 25 − (prosek − procena), može u minus
14. `migrations/0014_price_anchors.sql` – najslabiji (~55) koštaju 4, najbolji (~90) 17; krediti se najviše razlikuju između 60 i 90
15. `migrations/0015_budget_change.sql` – (zamenjeno sa 0016)
16. `migrations/0016_credits_budget_minus_value.sql` – (zamenjeno sa 0017)
17. `migrations/0017_free_credits.sql` – slobodni krediti se ne menjaju posle kola; promena početnih kredita važi za sve
18. `migrations/0018_no_periods.sql` – nema više perioda (tromesečja); trener se menja u bilo kom kolu

Ako si 0001–0003 već pokrenuo ranije, pokreni redom **0005**, **0006**, **0007**, **0008**, **0009**, **0010**, **0011**, **0012**, **0013**, **0014**, **0015**, **0016**, **0017** i **0018** (one koje još nisi). Tvoji postojeći igrači, kola i
timovi automatski prelaze u ligu „Odeljenje Fantazi“, a ti (admin) postaješ njen vlasnik.

## Kako radi

- Svako se registruje i na početnoj strani bira **Napravi ligu** ili **Uđi kodom**.
- Ko napravi ligu je njen **vlasnik**: bira temu (učionica, košarka, fudbal, kancelarija,
  esport, muzika, kuhinja, atletika, šah ili svoja tema), dodaje igrače, kola i unosi rezultate.
- Vlasnik može da postavi i druge **admine lige** (Upravljanje → Članovi).
- Prijatelji ulaze preko linka `/pridruzi/KOD` ili ukucaju kod na stranici „Pridruži se“.
- Javne lige se vide svima i u njih se ulazi bez koda.

## Redosled rada u ligi

1. Upravljanje → **Pravila** (budžet, broj igrača, bodovanje, cene)
2. Upravljanje → **Tema i nazivi** (scena, boja, kako se šta zove)
3. Upravljanje → **Igrači** (jedan po jedan ili ceo spisak odjednom)
4. Upravljanje → **Kola i rezultati**: dodaj kolo sa rokom
5. Članovi slažu timove do roka
6. Posle roka: unesi rezultate → **Obračunaj kolo** (poeni timova + nove cene)

Globalni admin (`profiles.is_admin = true`) vidi i može da menja sve lige.

## Fantazi poeni i cene (kao Evroliga Fantazi)

- Uneti rezultat (npr. kontrolni 0–100) se pretvara u **fantazi poene (FP)** izlomljenom linijom kroz 4 tačke:
  0 → −5, 55 → 4.4 (drži cenu 4), 90 → 18.7 (drži cenu 17), 100 → 30. Između tačaka ravno, ispod ~30 ide u minus.
  Zato se rezultati 60–90 (najčešći) najviše razlikuju u kreditima: 60 → 6.4, 70 → 10.5, 80 → 14.6, 90 → 18.7.
- Timovi dobijaju FP. Cena se posle kola menja po Evroliga formuli: `(FP − 1.1 × cena) / 25`
  (trener `(FP − cena) / 40`) → igrač drži cenu kad donese ~1.1 × svoja cena poena. Najniža cena 4.
- Upravljanje → Pravila → **Neka sajt sam podesi**: upišeš raspon rezultata,
  koliko imaju najslabiji i najbolji; sajt računa FP, cene i katedru. Upravljanje → Igrači → **Predloži cene** daje cene iz proseka (4–17).
- Košarka (indeks korisnosti) je već u FP – računa se 1:1.

## Procena proseka (katedra)

Pred svako kolo svaki tim na katedri upiše koliki će biti prosek.
Poeni = `25 − (prosek − procena)` (25 je podesivo): tačno → 25, 5 ispod → 20, 30 ispod → −5 (može u minus koliko god).
Ako preceniš (procena veća od proseka) – 0. Od migracije 0013.
Uključuje se u Upravljanje → Pravila → Bodovanje.
