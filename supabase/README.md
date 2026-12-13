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

Ako si 0001–0003 već pokrenuo ranije, pokreni redom **0005**, **0006**, **0007**, **0008**, **0009**, **0010**, **0011**, **0012** i **0013** (one koje još nisi). Tvoji postojeći igrači, kola i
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

- Uneti rezultat (npr. kontrolni 0–100) se pretvara u **fantazi poene (FP)**:
  `FP = fp_min + (fp_max − fp_min) × x^kriva`, gde je `x` deo raspona (0–1).
  Podrazumevano −5 do 30, kriva ≈ 1.82 → 100 = 30, 90 ≈ 24, 65 = 11, 50 ≈ 5, ispod ~35 ide u minus.
- Timovi dobijaju FP. Cena se posle kola menja po Evroliga formuli: `(FP − 1.1 × cena) / 25`
  (trener `(FP − cena) / 40`) → igrač drži cenu kad donese ~1.1 × svoja cena poena. Najniža cena 4.
- Upravljanje → Pravila → **Neka sajt sam podesi**: upišeš raspon rezultata i koliko je obično,
  sajt računa krivu, cene i katedru. Upravljanje → Igrači → **Predloži cene** daje cene iz proseka (4–16).
- Košarka (indeks korisnosti) je već u FP – računa se 1:1.

## Procena proseka (katedra)

Pred svako kolo svaki tim na katedri upiše koliki će biti prosek.
Poeni = `25 − (prosek − procena)` (25 je podesivo): tačno → 25, 5 ispod → 20, 30 ispod → −5 (može u minus koliko god).
Ako preceniš (procena veća od proseka) – 0. Od migracije 0013.
Uključuje se u Upravljanje → Pravila → Bodovanje.
