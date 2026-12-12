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

Ako si 0001–0003 već pokrenuo ranije, pokreni redom **0005**, **0006**, **0007**, **0008**, **0009**, **0010** i **0011** (one koje još nisi). Tvoji postojeći igrači, kola i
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

## Promena cena (kao Evroliga Fantazi)

- igrač: `(poeni − k × cena) / delilac`, zaokruženo na 0.1 – košarka: k = 1.1, delilac = 25
- trener: `(poeni − kT × cena) / delilacT` – košarka: kT = 1, delilacT = 40
- odsutan: −0.1 (podesivo), cena ne pada ispod minimalne
- poeni 0–100 (učionica…): `(poeni − 40 − 3.5 × cena) / 80`, trener `/ 140` → igrač sa obično X poena vredi (X − 40) ÷ 3.5
- ostale teme: Evroliga formula skalirana na svoje poene (pomeraj 0)

## Prognoza proseka

Pred svako kolo svaki tim na katedri (Moj tim) upiše koliki će biti prosek kontrolnog.
Ako je stvarni prosek prisutnih ≥ prognoze, tim dobija prognozu kao poene (× množilac); ako preceni – 0.
Uključuje se u Upravljanje → Pravila → Bodovanje.
