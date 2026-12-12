"use client";

import { useMemo, useState, useTransition } from "react";
import { CoachFurniture, Scene } from "@/components/scene";
import { SeatView, avatarColor, initials } from "@/components/seat";
import type { Player } from "@/lib/data";
import type { Lineup } from "@/lib/lineup";
import type { Labels, SceneKind } from "@/lib/themes";
import { SORT_LABELS, sortPlayers, type PlayerStat, type SortDir, type SortKey } from "@/lib/stats";
import { saveLineup } from "./actions";
import { KatedraPrediction, type PredictionProps } from "./prediction";


type Zone = "s" | "b";
type Slot = { zone: Zone; i: number };

const fit = (ids: string[], n: number): (string | null)[] => Array.from({ length: n }, (_, i) => ids[i] ?? null);

export function TeamBuilder({
  leagueId,
  roundId,
  boardText,
  players,
  settings,
  labels,
  scene,
  accent,
  initial,
  prev,
  available,
  coachLocked,
  lastPoints,
  stats,
  prediction,
}: {
  leagueId: string;
  roundId: number | null;
  boardText: string;
  players: Player[];
  settings: {
    starters: number;
    bench: number;
    transfers: number;
    captainMultiplier: number;
    benchMultiplier: number;
    coachEnabled: boolean;
    coachMode: "average" | "manual";
  };
  labels: Labels;
  scene: SceneKind;
  accent: string;
  initial: Lineup;
  prev: Lineup | null;
  available: number;
  coachLocked: boolean;
  lastPoints: Record<string, number | "ods.">;
  stats: Record<string, PlayerStat>;
  prediction?: PredictionProps | null;
}) {
  const readOnly = roundId == null;
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const known = (id: string) => byId.has(id);

  const [starters, setStarters] = useState(() => fit(initial.starters.filter(known), settings.starters));
  const [bench, setBench] = useState(() => fit(initial.bench.filter(known), settings.bench));
  const [coach, setCoach] = useState<string | null>(initial.coach && known(initial.coach) ? initial.coach : null);
  const [captain, setCaptain] = useState<string | null>(initial.captain);
  const [active, setActive] = useState<Slot | null>(null);
  const [swap, setSwap] = useState<Slot | null>(null);
  const [tab, setTab] = useState<"student" | "coach">("student");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("price");
  const [dir, setDir] = useState<SortDir>("desc");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const chosen = [...starters, ...bench].filter((x): x is string => x != null);
  const cost = [...chosen, settings.coachEnabled ? coach : null].reduce(
    (s, id) => s + (id ? Number(byId.get(id)?.price ?? 0) : 0),
    0,
  );
  const remaining = available - cost;
  const prevStudents = prev ? new Set([...prev.starters, ...prev.bench]) : null;
  const transfers = prevStudents ? chosen.filter((id) => !prevStudents.has(id)).length : 0;
  const captainValid = captain != null && starters.includes(captain);

  const problems: string[] = [];
  if (starters.some((x) => x == null)) problems.push(`Popuni „${labels.starters}“ (${settings.starters})`);
  if (bench.some((x) => x == null)) problems.push(`Popuni „${labels.bench}“ (${settings.bench})`);
  if (settings.coachEnabled && !coach) problems.push(`Izaberi: ${labels.coach.toLowerCase()}`);
  if (!captainValid) problems.push("Izaberi kapitena među starterima");
  if (remaining < -0.0001) problems.push("Prekoračen budžet");
  if (prevStudents && transfers > settings.transfers) problems.push(`Najviše ${settings.transfers} izmena po kolu`);

  const get = (s: Slot) => (s.zone === "s" ? starters[s.i] : bench[s.i]);
  const same = (a: Slot | null, b: Slot) => a != null && a.zone === b.zone && a.i === b.i;

  function setSlot(s: Slot, v: string | null) {
    (s.zone === "s" ? setStarters : setBench)((arr) => arr.map((x, j) => (j === s.i ? v : x)));
  }

  function add(id: string) {
    setMsg(null);
    const si = starters.indexOf(null);
    if (si >= 0) return setSlot({ zone: "s", i: si }, id);
    const bi = bench.indexOf(null);
    if (bi >= 0) setSlot({ zone: "b", i: bi }, id);
  }

  function remove(s: Slot) {
    setMsg(null);
    if (get(s) === captain) setCaptain(null);
    setSlot(s, null);
    setActive(null);
    setSwap(null);
  }

  function doSwap(a: Slot, b: Slot) {
    const s2 = [...starters];
    const b2 = [...bench];
    const arr = (z: Zone) => (z === "s" ? s2 : b2);
    const va = arr(a.zone)[a.i];
    arr(a.zone)[a.i] = arr(b.zone)[b.i];
    arr(b.zone)[b.i] = va;
    setStarters(s2);
    setBench(b2);
    if (captain && !s2.includes(captain)) setCaptain(null);
  }

  function goMarket(t: "student" | "coach") {
    setTab(t);
    document.getElementById("trziste")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function clickSeat(s: Slot) {
    if (readOnly) return;
    setMsg(null);
    if (swap) {
      if (!same(swap, s)) doSwap(swap, s);
      setSwap(null);
      setActive(null);
      return;
    }
    if (get(s) == null) return goMarket("student");
    setActive(same(active, s) ? null : s);
  }

  function save() {
    if (roundId == null) return;
    setMsg(null);
    startTransition(async () => {
      const res = await saveLineup({
        leagueId,
        roundId,
        starters: starters as string[],
        bench: bench as string[],
        coachId: settings.coachEnabled ? coach : null,
        captainId: captain,
      });
      setMsg(res.ok ? { ok: true, text: "Tim je sačuvan!" } : { ok: false, text: res.error });
    });
  }

  const full = !starters.includes(null) && !bench.includes(null);
  const market = sortPlayers(
    players
      .filter((p) => p.role === tab && (tab === "coach" || !chosen.includes(p.id)))
      .filter((p) => (p.name + " " + p.subtitle).toLowerCase().includes(query.toLowerCase())),
    sort,
    dir,
    stats,
    lastPoints,
  );

  const renderSeat = (s: Slot) => {
    const id = get(s);
    const p = id ? byId.get(id) ?? null : null;
    const isCap = id != null && id === captain;
    const isActive = same(active, s);
    const pts = id ? lastPoints[id] : undefined;
    return (
      <button
        type="button"
        key={`${s.zone}${s.i}`}
        onClick={() => clickSeat(s)}
        disabled={readOnly}
        className="relative outline-none"
        aria-label={p ? p.name : "Prazno mesto"}
      >
        <SeatView
          player={p}
          pts={pts}
          captain={isCap}
          isNew={id != null && prevStudents != null && !prevStudents.has(id)}
          ring={same(swap, s) ? "swap" : isActive ? "active" : "default"}
          pulse={Boolean(swap) && !same(swap, s)}
          dim={s.zone === "b"}
          emptyHot={Boolean(swap)}
          menu={
            isActive && p && !readOnly ? (
              <span
                className="absolute top-full z-20 mt-1 flex w-40 flex-col overflow-hidden rounded-lg border border-line bg-surface text-left text-sm text-foreground shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {s.zone === "s" && !isCap && (
                  <span role="button" tabIndex={0} onClick={() => { setCaptain(id); setActive(null); }} className="px-3 py-2 hover:bg-white/5">
                    ★ Kapiten (×{settings.captainMultiplier})
                  </span>
                )}
                <span role="button" tabIndex={0} onClick={() => { setSwap(s); setActive(null); }} className="px-3 py-2 hover:bg-white/5">
                  ⇅ Zameni mesto
                </span>
                <span role="button" tabIndex={0} onClick={() => remove(s)} className="px-3 py-2 text-bad hover:bg-bad/10">
                  ✕ Prodaj ({Number(p.price).toFixed(2)})
                </span>
              </span>
            ) : null
          }
        />
      </button>
    );
  };

  const coachP = coach ? byId.get(coach) ?? null : null;
  const teacherSeat = settings.coachEnabled ? (
    <button type="button" disabled={readOnly} onClick={() => goMarket("coach")} className="z-10" aria-label={`Izaberi: ${labels.coach}`}>
      <SeatView player={coachP} coach emptyLabel={labels.coachSpot} pts={settings.coachMode === "average" ? "prosek" : undefined} />
    </button>
  ) : null;
  // na katedri: procena proseka (i nastavnik, ako je uključen)
  const coachNode =
    teacherSeat || prediction ? (
      <>
        <div className="flex flex-wrap items-end justify-center gap-4">
          {prediction && <KatedraPrediction {...prediction} />}
          {teacherSeat}
        </div>
        <CoachFurniture scene={scene} />
      </>
    ) : undefined;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <StatBox label="Krediti" value={remaining.toFixed(2)} tone={remaining < -0.0001 ? "bad" : "good"} />
          <StatBox label="Vrednost tima" value={cost.toFixed(2)} />
          <StatBox
            label="Izmene"
            value={prevStudents ? `${transfers}/${settings.transfers}` : "∞"}
            tone={prevStudents != null && transfers > settings.transfers ? "bad" : undefined}
          />
        </div>

        <Scene
          scene={scene}
          accent={accent}
          header={boardText}
          coach={coachNode}
          startersLabel={`${labels.starters} · 100% poena`}
          benchLabel={`${labels.bench} · ${Math.round(settings.benchMultiplier * 100)}% poena`}
          starters={starters.map((_, i) => renderSeat({ zone: "s", i }))}
          bench={bench.map((_, i) => renderSeat({ zone: "b", i }))}
          footer={
            swap ? (
              <p className="mt-5 text-center text-sm font-semibold">
                <span className="rounded bg-black/70 px-2 py-1 text-white">
                  Klikni na drugo mesto za zamenu ·{" "}
                  <button className="underline" onClick={() => setSwap(null)}>otkaži</button>
                </span>
              </p>
            ) : null
          }
        />

        {!readOnly && (
          <div className="sticky bottom-3 z-20 flex flex-col gap-2 rounded-2xl border border-line bg-surface/95 p-3 shadow-2xl backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="text-sm">
              {msg ? (
                <span className={msg.ok ? "text-good" : "text-bad"}>{msg.text}</span>
              ) : problems.length ? (
                <span className="text-muted">{problems[0]}</span>
              ) : (
                <span className="text-good">Tim je spreman za čuvanje.</span>
              )}
            </div>
            <button
              onClick={save}
              disabled={pending || problems.length > 0}
              className="orange-band rounded-xl px-6 py-2.5 font-display text-lg font-extrabold uppercase tracking-wider text-white shadow-lg shadow-accent/25 hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
            >
              {pending ? "Čuvanje…" : "Sačuvaj tim"}
            </button>
          </div>
        )}
      </div>

      {!readOnly && (
        <aside id="trziste" className="min-w-0 scroll-mt-20 self-start rounded-2xl border border-line bg-surface/90 p-4 lg:sticky lg:top-20">
          <div className={`mb-3 grid ${settings.coachEnabled ? "grid-cols-2" : "grid-cols-1"} rounded-xl bg-background/60 p-1`}>
            {(settings.coachEnabled ? (["student", "coach"] as const) : (["student"] as const)).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg py-1.5 font-display text-sm font-bold uppercase tracking-wider ${
                  tab === t ? "bg-accent text-white" : "text-muted hover:text-foreground"
                }`}
              >
                {t === "student" ? labels.players : labels.coaches}
              </button>
            ))}
          </div>
          {tab === "coach" && coachLocked && (
            <p className="mb-2 rounded-lg bg-accent-2/10 px-3 py-2 text-xs text-accent-2">
              {labels.coach} se menja samo u prvom kolu perioda ({labels.period.toLowerCase()}).
            </p>
          )}
          <div className="mb-2 flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pretraga…"
              className="min-w-0 flex-1 rounded-lg border border-line bg-background/70 px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <select
              value={sort}
              onChange={(e) => {
                const k = e.target.value as SortKey;
                setSort(k);
                setDir(k === "name" ? "asc" : "desc");
              }}
              className="rounded-lg border border-line bg-background/70 px-2 text-sm"
              aria-label="Sortiranje"
            >
              {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                <option key={k} value={k}>{SORT_LABELS[k]}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setDir(dir === "asc" ? "desc" : "asc")}
              className="grid w-10 shrink-0 place-items-center rounded-lg border border-line bg-background/70 text-base font-bold text-accent hover:border-accent"
              aria-label={dir === "asc" ? "Rastuće – klikni za opadajuće" : "Opadajuće – klikni za rastuće"}
              title={dir === "asc" ? "Od najmanjeg" : "Od najvećeg"}
            >
              {dir === "asc" ? "↑" : "↓"}
            </button>
          </div>
          <ul className="max-h-[34rem] divide-y divide-line/60 overflow-y-auto">
            {market.map((p) => {
              const isCoach = p.role === "coach";
              const selected = isCoach && coach === p.id;
              const cantAfford = !selected && Number(p.price) - (isCoach && coachP ? Number(coachP.price) : 0) > remaining + 0.0001;
              const disabled = isCoach ? selected || (coachLocked && prev?.coach !== p.id) : full;
              return (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-base font-extrabold text-white"
                    style={{ background: isCoach ? "#1d2a45" : avatarColor(p.id) }}
                  >
                    {initials(p.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{p.name}</div>
                    <div className="truncate text-xs text-muted">
                      {p.subtitle ? `${p.subtitle} · ` : ""}posl. {lastPoints[p.id] ?? "–"} · pros. {stats[p.id]?.avg ?? "–"} ·{" "}
                      {stats[p.id]?.pct != null ? `${stats[p.id]!.pct}% timova` : "–"}
                    </div>
                  </div>
                  <span className={`font-display text-lg font-bold ${cantAfford ? "text-bad" : ""}`}>{Number(p.price).toFixed(2)}</span>
                  <button
                    disabled={disabled}
                    onClick={() => (isCoach ? setCoach(p.id) : add(p.id))}
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-bold text-white disabled:opacity-30 ${
                      selected ? "bg-good" : "bg-accent hover:brightness-110"
                    }`}
                    aria-label={`Izaberi ${p.name}`}
                  >
                    {selected ? "✓" : "+"}
                  </button>
                </li>
              );
            })}
            {market.length === 0 && <li className="py-6 text-center text-sm text-muted">Nema rezultata.</li>}
          </ul>
        </aside>
      )}
    </div>
  );
}

function StatBox({ label, value, tone }: { label: string; value: string; tone?: "bad" | "good" }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2/80 px-3 py-2.5 text-center">
      <div className={`font-display text-2xl font-bold leading-tight ${tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : ""}`}>
        {value}
      </div>
      <div className="font-display text-[11px] font-semibold uppercase tracking-[0.15em] text-muted">{label}</div>
    </div>
  );
}
