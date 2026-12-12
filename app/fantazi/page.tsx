import { Suspense, type ReactNode } from "react";
import { Flash, Loading, PageTitle, btnCls, inputCls } from "@/components/ui";
import { formatDate, getSession } from "@/lib/data";
import { GAMES, gameById, type ExternalFantasy, type Game } from "@/lib/fantasies";
import { getEntry, getEuroleague, getEventInfo, getF1 } from "@/lib/fantasy-feeds";
import { saveFantasy, toggleFantasy } from "./actions";

const nf = (n: number | null | undefined, digits = 0) =>
  n == null ? "–" : n.toLocaleString("sr-Latn-RS", { maximumFractionDigits: digits });

/** „za 2 d 4 h" do roka (van render funkcija, zbog React pravila čistoće) */
function timeLeft(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "rok je prošao";
  const h = Math.floor(ms / 3_600_000);
  const d = Math.floor(h / 24);
  if (d > 0) return `za ${d} d ${h % 24} h`;
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `za ${h} h ${m} min` : `za ${m} min`;
}

/* ---------------- sitni delovi ---------------- */

function Badge({ game, size = "md" }: { game: Game; size?: "md" | "lg" }) {
  const [bg, fg] = game.colors;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-xl font-display font-extrabold tracking-tight shadow-lg ${
        size === "lg" ? "h-14 w-14 text-xl" : "h-11 w-11 text-base"
      }`}
      style={{ background: bg, color: fg, boxShadow: `0 8px 24px -8px ${fg}66`, border: `1px solid ${fg}55` }}
      aria-hidden
    >
      {game.short}
    </span>
  );
}

function Tile({ label, value, accent }: { label: string; value: ReactNode; accent?: string }) {
  return (
    <div className="rounded-lg bg-background/60 px-2 py-2 text-center">
      <div className="font-display text-xl font-bold leading-tight sm:text-2xl" style={accent ? { color: accent } : undefined}>
        {value}
      </div>
      <div className="font-display text-[10px] uppercase tracking-[0.15em] text-muted">{label}</div>
    </div>
  );
}

function Deadline({ label, iso, accent }: { label: string; iso: string; accent: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-background/40 px-3 py-2 text-sm">
      <span className="text-muted">
        {label}: <span className="text-foreground">{formatDate(iso)}</span>
      </span>
      <span className="shrink-0 font-display font-bold uppercase tracking-wide" style={{ color: accent }}>
        {timeLeft(iso)}
      </span>
    </div>
  );
}

function Bars({ data, accent }: { data: { event: number; points: number }[]; accent: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data.map((d) => d.points), 1);
  return (
    <div>
      <div className="mb-1 font-display text-[10px] uppercase tracking-[0.15em] text-muted">Poeni po kolu</div>
      <div className="flex h-20 items-end gap-1">
        {data.map((d) => (
          <div key={d.event} className="group flex h-full flex-1 flex-col justify-end" title={`Kolo ${d.event}: ${nf(d.points, 1)}`}>
            <span className="mb-0.5 text-center text-[10px] text-muted opacity-0 transition group-hover:opacity-100">
              {nf(d.points)}
            </span>
            <div
              className="rounded-t transition group-hover:brightness-125"
              style={{ height: `${Math.max(4, (d.points / max) * 100)}%`, background: accent, opacity: 0.85 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1">
        {data.map((d) => (
          <span key={d.event} className="flex-1 text-center text-[10px] text-muted">
            {d.event}
          </span>
        ))}
      </div>
    </div>
  );
}

function ManualStats({ row, accent }: { row: ExternalFantasy; accent: string }) {
  if (row.points == null && row.rank == null) {
    return (
      <p className="rounded-lg border border-dashed border-line px-3 py-2 text-sm text-muted">
        Ova igra nema javne podatke o timovima. Upiši svoje poene i plasman u „Podesi“ da ih vidiš ovde.
      </p>
    );
  }
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Tile label="Moji poeni" value={nf(row.points, 1)} accent={accent} />
        <Tile label="Plasman" value={row.rank ? `${nf(row.rank)}.` : "–"} />
      </div>
      <p className="mt-1 text-right text-[11px] text-muted">upisano {formatDate(row.updated_at)}</p>
    </div>
  );
}

const Unavailable = () => <p className="text-sm text-muted">Podaci trenutno nisu dostupni. Pokušaj malo kasnije.</p>;

/* ---------------- podaci po igri ---------------- */

async function PlatformData({ game, row }: { game: Game; row: ExternalFantasy }) {
  const platform = game.id as "fpl" | "nba";
  const accent = game.colors[1];
  const [ev, entry] = await Promise.all([
    getEventInfo(platform),
    row.external_id ? getEntry(platform, row.external_id) : Promise.resolve(null),
  ]);
  const eventLabel = platform === "nba" ? "Poslednji dan" : `Kolo ${entry?.currentEvent ?? ""}`;

  return (
    <div className="space-y-3">
      {entry ? (
        <>
          <p className="text-sm text-muted">
            <span className="font-semibold text-foreground">{entry.name}</span> · {entry.manager}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tile label="Ukupno" value={nf(entry.points, 1)} accent={accent} />
            <Tile label="Plasman" value={entry.rank ? nf(entry.rank) : "–"} />
            <Tile label={eventLabel} value={nf(entry.eventPoints, 1)} />
            <Tile label="Prosek kola" value={nf(ev?.current?.average, 1)} />
          </div>
          <Bars data={entry.history} accent={accent} />
        </>
      ) : row.external_id ? (
        <p className="text-sm text-bad">Tim sa ID-em {row.external_id} nije pronađen. Proveri ID u „Podesi“.</p>
      ) : (
        <p className="rounded-lg border border-dashed border-line px-3 py-2 text-sm text-muted">
          Upiši <span className="text-foreground">ID svog tima</span> u „Podesi“ i ovde ćeš videti poene, plasman i
          grafikon po kolima. Lozinka ne treba.
        </p>
      )}
      {!entry && ev?.current && (
        <div className="grid grid-cols-3 gap-2">
          <Tile label={`Prosek · ${ev.current.name.replace("Gameweek", "Kolo").replace("Day", "dan")}`} value={nf(ev.current.average, 1)} accent={accent} />
          <Tile label="Najviše" value={nf(ev.current.highest, 1)} />
          <Tile label="Igrača" value={ev.totalPlayers ? `${nf(ev.totalPlayers / 1e6, 1)} M` : "–"} />
        </div>
      )}
      {ev?.next ? (
        <Deadline label={`Rok · ${ev.next.name.replace("Gameweek", "Kolo").replace("Day", "dan")}`} iso={ev.next.deadline} accent={accent} />
      ) : (
        !ev && <Unavailable />
      )}
    </div>
  );
}

async function F1Data({ game, row }: { game: Game; row: ExternalFantasy }) {
  const accent = game.colors[1];
  const f1 = await getF1();
  return (
    <div className="space-y-3">
      <ManualStats row={row} accent={accent} />
      {!f1 ? (
        <Unavailable />
      ) : (
        <>
          {f1.next ? (
            <>
              <p className="text-sm">
                <span className="text-muted">Sledeća trka ({f1.next.round}.):</span>{" "}
                <span className="font-semibold">{f1.next.name}</span>
                {f1.next.sprint && <span className="ml-2 rounded bg-surface-2 px-1.5 text-xs text-muted">sprint</span>}
              </p>
              <Deadline label="Rok za izmene" iso={f1.next.deadline} accent={accent} />
            </>
          ) : (
            <p className="rounded-lg border border-line bg-background/40 px-3 py-2 text-sm text-muted">
              Sezona {f1.season} je završena. Nova sezona počinje u martu.
            </p>
          )}
          {f1.standings.length > 0 && (
            <div>
              <div className="mb-1 font-display text-[10px] uppercase tracking-[0.15em] text-muted">
                Šampionat vozača {f1.season}
              </div>
              <ol className="space-y-1">
                {f1.standings.map((d) => (
                  <li key={d.code} className="flex items-center gap-2 text-sm">
                    <span className="w-5 text-right font-display font-bold text-muted">{d.pos}</span>
                    <span className="w-10 font-display font-bold" style={{ color: d.pos === 1 ? accent : undefined }}>
                      {d.code}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted">{d.team}</span>
                    <span className="font-display font-bold">{d.points}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </div>
  );
}

async function EuroleagueData({ game, row }: { game: Game; row: ExternalFantasy }) {
  const accent = game.colors[1];
  const el = await getEuroleague();
  return (
    <div className="space-y-3">
      <ManualStats row={row} accent={accent} />
      {!el ? (
        <Unavailable />
      ) : (
        <>
          {el.nextStart && (
            <Deadline
              label={el.nextStart.round === el.round ? "Sledeća utakmica kola" : `${el.nextStart.round}. kolo počinje`}
              iso={el.nextStart.start}
              accent={accent}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 font-display text-[10px] uppercase tracking-[0.15em] text-muted">
                {el.round}. kolo · {el.dates}
              </div>
              <ul className="space-y-0.5 text-sm">
                {el.games.map((g) => (
                  <li key={g.home + g.away} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate">{g.home}</span>
                    <span className="shrink-0 font-display font-bold" style={{ color: g.played ? accent : undefined }}>
                      {g.played ? `${g.homeScore}:${g.awayScore}` : "–"}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-right">{g.away}</span>
                  </li>
                ))}
              </ul>
            </div>
            {el.standings.length > 0 && (
              <div>
                <div className="mb-1 font-display text-[10px] uppercase tracking-[0.15em] text-muted">Tabela</div>
                <ol className="space-y-0.5 text-sm">
                  {el.standings.map((s) => (
                    <li key={s.club} className="flex items-center gap-2">
                      <span className="w-5 text-right font-display font-bold text-muted">{s.pos}</span>
                      <span className="min-w-0 flex-1 truncate">{s.club}</span>
                      <span className="font-display font-bold">
                        {s.w}-{s.l}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function GameData({ game, row }: { game: Game; row: ExternalFantasy }) {
  switch (game.id) {
    case "fpl":
    case "nba":
      return <PlatformData game={game} row={row} />;
    case "f1":
      return <F1Data game={game} row={row} />;
    case "euroleague":
      return <EuroleagueData game={game} row={row} />;
    default:
      return (
        <div className="space-y-3">
          <ManualStats row={row} accent={game.colors[1]} />
          <p className="text-sm text-muted">{game.blurb}</p>
        </div>
      );
  }
}

/* ---------------- kartica igre ---------------- */

function GameCard({ game, row }: { game: Game; row: ExternalFantasy }) {
  const [bg, fg] = game.colors;
  const showManual = !(game.idData && row.external_id);
  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface/90 shadow-lg shadow-black/20">
      <div
        className="relative overflow-hidden px-5 pb-4 pt-5"
        style={{ background: `linear-gradient(120deg, ${bg}, ${bg}cc 55%, transparent)` }}
      >
        <div className="stripe-bg pointer-events-none absolute inset-0" />
        <div className="relative flex items-center gap-3">
          <Badge game={game} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-2xl font-extrabold uppercase leading-tight">{game.name}</h2>
            <p className="truncate text-sm text-white/70">{row.team_name || game.sport}</p>
          </div>
          <a
            href={game.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg px-4 py-2 font-display text-sm font-bold uppercase tracking-wider shadow-lg transition hover:brightness-110"
            style={{ background: fg, color: bg }}
          >
            Otvori ↗
          </a>
        </div>
      </div>
      <div className="h-[3px]" style={{ background: fg }} />

      <div className="flex-1 p-5">
        <Suspense fallback={<div className="h-24 animate-pulse rounded-lg bg-surface-2/60" />}>
          <GameData game={game} row={row} />
        </Suspense>
      </div>

      <details className="group border-t border-line">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 font-display text-sm font-semibold uppercase tracking-wider text-muted hover:text-foreground">
          Podesi
          <span className="transition group-open:rotate-180">▾</span>
        </summary>
        <form action={saveFantasy} className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
          <input type="hidden" name="game" value={game.id} />
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-muted">Naziv mog tima</span>
            <input name="team_name" defaultValue={row.team_name} maxLength={60} className={inputCls} placeholder="npr. Košarkaški Orlovi" />
          </label>
          {game.idData && (
            <label className="text-sm sm:col-span-2">
              <span className="mb-1 block text-muted">{game.idData.label}</span>
              <input
                name="external_id"
                defaultValue={row.external_id}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={12}
                className={inputCls}
                placeholder="npr. 1234567"
              />
              <span className="mt-1 block text-xs text-muted">{game.idData.help}</span>
            </label>
          )}
          {showManual && (
            <>
              <label className="text-sm">
                <span className="mb-1 block text-muted">Moji poeni</span>
                <input name="points" defaultValue={row.points ?? ""} inputMode="decimal" className={inputCls} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-muted">Plasman</span>
                <input name="rank" defaultValue={row.rank ?? ""} inputMode="numeric" className={inputCls} />
              </label>
            </>
          )}
          <div className="sm:col-span-2">
            <button className={btnCls}>Sačuvaj</button>
          </div>
        </form>
      </details>
    </article>
  );
}

/* ---------------- stranica ---------------- */

async function Hub() {
  const { supabase } = await getSession();
  const { data } = await supabase
    .from("external_fantasies")
    .select("game, team_name, external_id, points, rank, updated_at")
    .order("created_at");
  const rows = ((data ?? []) as ExternalFantasy[]).filter((r) => gameById(r.game));
  const chosen = new Set(rows.map((r) => r.game));

  return (
    <div className="space-y-8">
      {rows.length === 0 ? (
        <section className="hero-glow relative overflow-hidden rounded-3xl border border-line p-6 sm:p-10">
          <div className="stripe-bg pointer-events-none absolute inset-0" />
          <div className="relative max-w-xl">
            <h2 className="font-display text-3xl font-extrabold uppercase leading-none sm:text-4xl">
              Sve tvoje fantazi <span className="text-accent">na jednom mestu</span>
            </h2>
            <p className="mt-3 text-muted">
              Izaberi ispod koje fantazi igraš. Dobićeš karticu sa rokom za izmene, poenima i tabelama, i dugme koje te vodi
              pravo na tu igru.
            </p>
          </div>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {rows.map((row) => (
            <GameCard key={row.game} game={gameById(row.game)!} row={row} />
          ))}
        </div>
      )}

      <section>
        <h2 className="mb-1 font-display text-2xl font-extrabold uppercase tracking-wide">Koje fantazi igraš?</h2>
        <p className="mb-3 text-sm text-muted">Klikni da dodaš ili skloniš igru.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((g) => {
            const on = chosen.has(g.id);
            return (
              <form key={g.id} action={toggleFantasy}>
                <input type="hidden" name="game" value={g.id} />
                <button
                  className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition hover:-translate-y-0.5 ${
                    on ? "border-accent/70 bg-accent/10" : "border-line bg-surface/80 hover:border-accent/50"
                  }`}
                >
                  <Badge game={g} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-lg font-bold uppercase">{g.name}</span>
                    <span className="block truncate text-xs text-muted">{g.sport}</span>
                  </span>
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border font-bold ${
                      on ? "border-accent bg-accent text-white" : "border-line text-muted"
                    }`}
                    aria-label={on ? "Igram" : "Dodaj"}
                  >
                    {on ? "✓" : "+"}
                  </span>
                </button>
              </form>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-muted">
          Prijava na svaku igru ostaje na njenom zvaničnom sajtu: ovde se nikad ne upisuje lozinka. Podaci se preuzimaju iz
          javnih izvora i osvežavaju na nekoliko minuta.
        </p>
      </section>
    </div>
  );
}

async function Messages({ searchParams }: { searchParams: PageProps<"/fantazi">["searchParams"] }) {
  const sp = await searchParams;
  return <Flash error={sp.greska} ok={sp.ok} />;
}

export default function Page({ searchParams }: PageProps<"/fantazi">) {
  return (
    <>
      <PageTitle kicker="Sve fantazi" sub="Fantasy Premier League, NBA, Evroliga, F1 i Liga šampiona: pregled i prečice do svake igre.">
        Moje fantazi igre
      </PageTitle>
      <Suspense fallback={null}>
        <Messages searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Loading />}>
        <Hub />
      </Suspense>
    </>
  );
}
