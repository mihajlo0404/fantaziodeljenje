"use client";

import { useEffect, useLayoutEffect, useMemo, useState, useTransition, type DragEvent } from "react";
import { CoachFurniture, Scene } from "@/components/scene";
import { SeatView, avatarColor, initials, lastName } from "@/components/seat";
import type { Player } from "@/lib/data";
import type { Lineup } from "@/lib/lineup";
import type { Labels, SceneKind } from "@/lib/themes";
import { SORT_LABELS, sortPlayers, type PlayerStat, type SortDir, type SortKey } from "@/lib/stats";
import { saveLineup } from "./actions";
import { KatedraPrediction, type PredictionProps } from "./prediction";

type Zone = "s" | "b";
type Slot = { zone: Zone; i: number };
/** Šta se trenutno prevlači: igrač sa tržišta ili igrač sa mesta u timu. */
type Drag = { kind: "market"; id: string; role: "student" | "coach" } | { kind: "seat"; slot: Slot } | null;

const fit = (ids: string[], n: number): (string | null)[] => Array.from({ length: n }, (_, i) => ids[i] ?? null);
const slotKey = (s: Slot) => `${s.zone}${s.i}`;

/** Visina zaglavlja sajta, da traka sa dugmetom „Sačuvaj“ stoji odmah ispod njega. */
function useHeaderHeight() {
  const [h, setH] = useState(64);
  useEffect(() => {
    const el = document.querySelector("body > header");
    if (!el) return;
    // na telefonu gornji meni nije zakačen → traka ide skroz gore
    const update = () => setH(getComputedStyle(el).position === "sticky" ? Math.round(el.getBoundingClientRect().height) : 0);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  return h;
}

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
  lastPoints: Record<string, number | "ods.">;
  stats: Record<string, PlayerStat>;
  prediction?: PredictionProps | null;
}) {
  const readOnly = roundId == null;
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const known = (id: string) => byId.has(id);
  const headerH = useHeaderHeight();

  const [starters, setStarters] = useState(() => fit(initial.starters.filter(known), settings.starters));
  const [bench, setBench] = useState(() => fit(initial.bench.filter(known), settings.bench));
  const [coach, setCoach] = useState<string | null>(initial.coach && known(initial.coach) ? initial.coach : null);
  const [captain, setCaptain] = useState<string | null>(initial.captain);
  const [active, setActive] = useState<Slot | null>(null);
  const [swap, setSwap] = useState<Slot | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [over, setOver] = useState<string | null>(null);
  const [tab, setTab] = useState<"student" | "coach">("student");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("price");
  const [dir, setDir] = useState<SortDir>("desc");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // stranica ostaje skrivena (Activity) kad se ode na drugu – otvoren meni / zamena / prevlačenje se ne čuvaju
  useLayoutEffect(
    () => () => {
      setActive(null);
      setSwap(null);
      setDrag(null);
      setOver(null);
    },
    [],
  );

  // klik van mesta zatvara meni
  useEffect(() => {
    if (!active) return;
    const close = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest("[data-seat],[data-market]")) setActive(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (setActive(null), setSwap(null));
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [active]);

  const chosen = [...starters, ...bench].filter((x): x is string => x != null);
  const cost = [...chosen, settings.coachEnabled ? coach : null].reduce(
    (s, id) => s + (id ? Number(byId.get(id)?.price ?? 0) : 0),
    0,
  );
  const remaining = available - cost;
  const prevStudents = prev ? new Set([...prev.starters, ...prev.bench]) : null;
  const transfers = prevStudents ? chosen.filter((id) => !prevStudents.has(id)).length : 0;
  const captainValid = captain != null && starters.includes(captain);
  // bez izabranog kapitena čuva se najskuplji starter
  const autoCaptain = captainValid
    ? null
    : (starters.filter((x): x is string => x != null).sort((a, b) => Number(byId.get(b)?.price ?? 0) - Number(byId.get(a)?.price ?? 0))[0] ?? null);

  const problems: string[] = [];
  const emptyS = starters.filter((x) => x == null).length;
  const emptyB = bench.filter((x) => x == null).length;
  if (emptyS) problems.push(`Popuni „${labels.starters}“ (još ${emptyS})`);
  if (emptyB) problems.push(`Popuni „${labels.bench}“ (još ${emptyB})`);
  if (settings.coachEnabled && !coach) problems.push(`Izaberi: ${labels.coach.toLowerCase()}`);
  if (remaining < -0.0001) problems.push(`Prekoračen budžet za ${(-remaining).toFixed(2)}`);
  if (prevStudents && transfers > settings.transfers) problems.push(`Najviše ${settings.transfers} izmena po kolu (sad ${transfers})`);

  const get = (s: Slot) => (s.zone === "s" ? starters[s.i] : bench[s.i]);
  const same = (a: Slot | null, b: Slot) => a != null && a.zone === b.zone && a.i === b.i;

  function setSlot(s: Slot, v: string | null) {
    (s.zone === "s" ? setStarters : setBench)((arr) => arr.map((x, j) => (j === s.i ? v : x)));
  }

  /** Stavi igrača na mesto; ako je mesto zauzeto, stari igrač se prodaje. */
  function place(s: Slot, id: string) {
    setMsg(null);
    if (get(s) === captain) setCaptain(null);
    setSlot(s, id);
    setActive(null);
    setSwap(null);
  }

  function add(id: string) {
    setMsg(null);
    if (active) return place(active, id); // izabrano mesto → zamena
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
    setMsg(null);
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
    if (window.matchMedia("(max-width: 1023px)").matches) {
      document.getElementById("trziste")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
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
    if (get(s) == null) {
      setActive(s); // prazno mesto: sledeći izabran igrač ide baš ovde
      return goMarket("student");
    }
    setActive(same(active, s) ? null : s);
  }

  function save() {
    if (roundId == null) return;
    setMsg(null);
    const cap = captainValid ? captain : autoCaptain;
    startTransition(async () => {
      const res = await saveLineup({
        leagueId,
        roundId,
        starters: starters as string[],
        bench: bench as string[],
        coachId: settings.coachEnabled ? coach : null,
        captainId: cap,
      });
      if (res.ok && !captainValid) setCaptain(cap);
      setMsg(
        res.ok
          ? { ok: true, text: captainValid ? "Tim je sačuvan!" : `Tim je sačuvan! Kapiten: ${lastName(byId.get(cap!)?.name ?? "")} (automatski)` }
          : { ok: false, text: res.error },
      );
    });
  }

  // ---------- prevlačenje (drag & drop) ----------

  function startDrag(e: DragEvent, d: NonNullable<Drag>, label: string) {
    if (readOnly) return e.preventDefault();
    e.dataTransfer.setData("text/plain", label);
    e.dataTransfer.effectAllowed = "move";
    setActive(null);
    setSwap(null);
    setMsg(null);
    // posle početka prevlačenja, da pretraživač stigne da napravi sliku
    requestAnimationFrame(() => setDrag(d));
  }
  function endDrag() {
    setDrag(null);
    setOver(null);
  }
  function allowDrop(e: DragEvent, key: string, ok: boolean) {
    if (!ok) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (over !== key) setOver(key);
  }
  const dropOnSeat = (s: Slot) => {
    const d = drag;
    endDrag();
    if (!d) return;
    if (d.kind === "seat") {
      if (!same(d.slot, s)) doSwap(d.slot, s);
    } else if (d.role === "student") {
      place(s, d.id);
    }
  };
  const seatAccepts = (s: Slot) =>
    drag != null && (drag.kind === "seat" ? !same(drag.slot, s) : drag.role === "student");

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
    const isCap = id != null && (id === captain || (!captainValid && id === autoCaptain && s.zone === "s"));
    const isActive = same(active, s);
    const pts = id ? lastPoints[id] : undefined;
    const hot = over === slotKey(s);
    const dragging = drag?.kind === "seat" && same(drag.slot, s);
    // zadnji red: meni se otvara NAVIŠE da ga ne odseče ivica scene
    const up = s.zone === "b" || (settings.bench === 0 && s.i >= settings.starters - 2);
    return (
      <div
        role="button"
        tabIndex={readOnly ? -1 : 0}
        key={slotKey(s)}
        data-seat
        draggable={!readOnly && p != null}
        onDragStart={(e) => p && startDrag(e, { kind: "seat", slot: s }, p.name)}
        onDragEnd={endDrag}
        onDragOver={(e) => allowDrop(e, slotKey(s), seatAccepts(s))}
        onDragLeave={() => over === slotKey(s) && setOver(null)}
        onDrop={(e) => {
          e.preventDefault();
          dropOnSeat(s);
        }}
        onClick={() => clickSeat(s)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            clickSeat(s);
          }
        }}
        title={
          readOnly
            ? undefined
            : p
              ? `${p.name} – klikni za opcije ili prevuci na drugo mesto / na listu da prodaš`
              : "Prazno mesto – klikni pa izaberi igrača sa liste, ili ga prevuci ovde"
        }
        className={`group relative rounded-xl outline-none transition focus-visible:ring-2 focus-visible:ring-accent-2 ${
          readOnly ? "" : "cursor-pointer"
        } ${isActive ? "z-30" : ""} ${dragging ? "opacity-40" : ""} ${hot ? "scale-110" : ""}`}
        aria-label={p ? p.name : "Prazno mesto"}
      >
        <SeatView
          player={p}
          pts={pts}
          captain={isCap}
          isNew={id != null && prevStudents != null && !prevStudents.has(id)}
          ring={hot || same(swap, s) ? "swap" : isActive ? "active" : "default"}
          pulse={(Boolean(swap) && !same(swap, s)) || (seatAccepts(s) && !hot)}
          dim={s.zone === "b"}
          emptyHot={Boolean(swap) || hot || (isActive && !p) || (drag?.kind === "market" && drag.role === "student")}
          emptyLabel={isActive && !p ? "Izaberi →" : undefined}
          menu={
            isActive && p && !readOnly ? (
              <span
                className={`absolute z-40 flex w-48 flex-col overflow-hidden rounded-lg border border-line bg-surface text-left text-sm text-foreground shadow-2xl ${
                  up ? "bottom-full mb-1" : "top-full mt-1"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                {s.zone === "s" && id !== captain && (
                  <MenuItem onClick={() => { setCaptain(id); setActive(null); }} hint={`Kapiten donosi ×${settings.captainMultiplier} poena`}>
                    ★ Kapiten (×{settings.captainMultiplier})
                  </MenuItem>
                )}
                <MenuItem onClick={() => { setSwap(s); setActive(null); }} hint="Pa klikni drugo mesto u timu">
                  ⇅ Pomeri na drugo mesto
                </MenuItem>
                <MenuItem
                  onClick={() => goMarket("student")}
                  hint="Klikni igrača na listi – on ulazi umesto ovog"
                >
                  ⇄ Zameni sa liste
                </MenuItem>
                <MenuItem onClick={() => remove(s)} danger hint="Igrač izlazi iz tima, krediti se vraćaju">
                  ✕ Prodaj ({Number(p.price).toFixed(2)})
                </MenuItem>
              </span>
            ) : null
          }
        />
      </div>
    );
  };

  const coachP = coach ? byId.get(coach) ?? null : null;
  const coachHot = over === "coach";
  const coachAccepts = drag?.kind === "market" && drag.role === "coach";
  const teacherSeat = settings.coachEnabled ? (
    <button
      type="button"
      disabled={readOnly}
      onClick={() => goMarket("coach")}
      onDragOver={(e) => allowDrop(e, "coach", coachAccepts)}
      onDragLeave={() => coachHot && setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        const d = drag;
        endDrag();
        if (d?.kind === "market" && d.role === "coach") setCoach(d.id);
      }}
      className={`z-10 rounded-xl transition ${coachHot ? "scale-110" : ""}`}
      aria-label={`Izaberi: ${labels.coach}`}
      title={readOnly ? undefined : `Klikni za listu (${labels.coaches.toLowerCase()}) ili prevuci ovde`}
    >
      <SeatView
        player={coachP}
        coach
        emptyLabel={labels.coachSpot}
        pts={settings.coachMode === "average" ? "prosek" : undefined}
        ring={coachHot ? "swap" : "default"}
        pulse={coachAccepts && !coachHot}
        emptyHot={coachAccepts}
      />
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

  const activeName = active ? (get(active) ? byId.get(get(active)!)?.name : null) : null;
  const sellHot = over === "sell";

  return (
    <div className="space-y-4" style={{ ["--hdr" as string]: `${headerH}px` }}>
      {/* Traka sa kreditima i dugmetom „Sačuvaj“ – uvek vidljiva na vrhu */}
      <div className="sticky top-[var(--hdr)] z-20 -mx-1 flex items-center gap-1.5 rounded-xl border border-line bg-surface/95 p-1.5 shadow-2xl backdrop-blur sm:gap-3 sm:rounded-2xl sm:p-2.5">
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 sm:gap-2">
          <StatBox label="Slobodni krediti" value={remaining.toFixed(2)} tone={remaining < -0.0001 ? "bad" : "good"} tip="Ne menjaju se posle kola – kad igrači poskupe, raste vrednost tima, a pri prodaji dobijaš njihovu novu cenu" />
          <StatBox label="Vrednost tima" value={cost.toFixed(2)} tip="Zbir cena svih u timu" />
          <StatBox
            label="Izmene"
            value={prevStudents ? `${transfers}/${settings.transfers}` : "∞"}
            tone={prevStudents != null && transfers > settings.transfers ? "bad" : undefined}
            tip={prevStudents ? "Novi igrači u odnosu na prošlo kolo" : "Prvo kolo – izmene su neograničene"}
          />
        </div>
        {!readOnly && (
          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden min-w-0 text-sm sm:block sm:w-52">
              {msg ? (
                <span className={msg.ok ? "text-good" : "text-bad"}>{msg.text}</span>
              ) : problems.length ? (
                <span className="text-muted" title={problems.join("\n")}>
                  {problems[0]}
                  {problems.length > 1 && <span className="text-accent-2"> (+{problems.length - 1})</span>}
                </span>
              ) : (
                <span className="text-good">Tim je spreman ✓</span>
              )}
            </div>
            <button
              onClick={save}
              disabled={pending || problems.length > 0}
              data-tip={problems.length ? problems.join(" · ") : "Sačuvaj tim za ovo kolo"}
              data-tip-pos="below-end"
              className="orange-band shrink-0 rounded-lg px-3 py-2 font-display text-sm sm:rounded-xl sm:px-5 sm:py-2.5 sm:text-lg font-extrabold uppercase tracking-wider text-white shadow-lg shadow-accent/25 hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
            >
              {pending ? "Čuvanje…" : <>Sačuvaj<span className="hidden sm:inline"> tim</span></>}
            </button>
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="-mt-2 px-1 text-xs sm:hidden">
          {msg ? (
                <span className={msg.ok ? "text-good" : "text-bad"}>{msg.text}</span>
              ) : problems.length ? (
                <span className="text-muted" title={problems.join("\n")}>
                  {problems[0]}
                  {problems.length > 1 && <span className="text-accent-2"> (+{problems.length - 1})</span>}
                </span>
              ) : (
                <span className="text-good">Tim je spreman ✓</span>
              )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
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
              ) : !readOnly ? (
                <p className="mt-5 text-center text-xs font-semibold">
                  <span className="rounded bg-black/60 px-2 py-1 text-white/90">
                    Savet: prevuci igrača sa liste na mesto, mesto na mesto, ili iz tima na listu da ga prodaš
                  </span>
                </p>
              ) : null
            }
          />
        </div>

        {!readOnly && (
          <aside
            id="trziste"
            data-market
            onDragOver={(e) => allowDrop(e, "sell", drag?.kind === "seat")}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const d = drag;
              endDrag();
              if (d?.kind === "seat") remove(d.slot);
            }}
            className={`relative min-w-0 scroll-mt-[calc(var(--hdr)_+_6rem)] self-start rounded-2xl border bg-surface/90 p-4 transition lg:sticky lg:top-[calc(var(--hdr)_+_6rem)] ${
              sellHot ? "border-bad bg-bad/10" : drag?.kind === "seat" ? "border-bad/50 border-dashed" : "border-line"
            }`}
          >
            {drag?.kind === "seat" && (
              <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-2xl bg-background/70 font-display text-lg font-bold uppercase tracking-wider text-bad">
                Pusti ovde da prodaš
              </div>
            )}
            <div className={`mb-3 grid ${settings.coachEnabled ? "grid-cols-2" : "grid-cols-1"} rounded-xl bg-background/60 p-1`}>
              {(settings.coachEnabled ? (["student", "coach"] as const) : (["student"] as const)).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-lg py-1.5 font-display text-sm font-bold uppercase tracking-wider ${
                    tab === t ? "bg-accent text-white" : "text-muted hover:bg-white/5 hover:text-foreground"
                  }`}
                >
                  {t === "student" ? labels.players : labels.coaches}
                </button>
              ))}
            </div>
            {active && tab === "student" && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-accent/15 px-3 py-2 text-xs text-foreground">
                <span>
                  {activeName ? (
                    <>Biraš zamenu za <strong>{activeName}</strong> – klikni ⇄ kod igrača</>
                  ) : (
                    <>Biraš igrača za prazno mesto – klikni +</>
                  )}
                </span>
                <button className="shrink-0 underline hover:text-accent-2" onClick={() => setActive(null)}>otkaži</button>
              </div>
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
                className="rounded-lg border border-line bg-background/70 px-2 text-sm hover:border-accent"
                aria-label="Sortiranje"
                title="Sortiraj listu"
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>{SORT_LABELS[k]}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setDir(dir === "asc" ? "desc" : "asc")}
                className="grid w-10 shrink-0 place-items-center rounded-lg border border-line bg-background/70 text-base font-bold text-accent hover:border-accent hover:bg-accent/10"
                aria-label={dir === "asc" ? "Rastuće – klikni za opadajuće" : "Opadajuće – klikni za rastuće"}
                title={dir === "asc" ? "Od najmanjeg – klikni za obrnuto" : "Od najvećeg – klikni za obrnuto"}
              >
                {dir === "asc" ? "↑" : "↓"}
              </button>
            </div>
            <ul className="max-h-[calc(100vh_-_var(--hdr)_-_16rem)] min-h-64 divide-y divide-line/60 overflow-y-auto">
              {market.map((p) => {
                const isCoach = p.role === "coach";
                const selected = isCoach && coach === p.id;
                const outPrice = isCoach ? (coachP ? Number(coachP.price) : 0) : active && get(active) ? Number(byId.get(get(active)!)?.price ?? 0) : 0;
                const cantAfford = !selected && Number(p.price) - outPrice > remaining + 0.0001;
                const replacing = !isCoach && active != null && get(active) != null;
                const disabled = isCoach ? selected : full && !active;
                const draggable = !disabled || (!isCoach && full);
                return (
                  <li
                    key={p.id}
                    draggable={draggable}
                    onDragStart={(e) => startDrag(e, { kind: "market", id: p.id, role: p.role }, p.name)}
                    onDragEnd={endDrag}
                    className={`flex items-center gap-3 rounded-lg px-1 py-2 transition hover:bg-white/[0.04] ${draggable ? "cursor-grab active:cursor-grabbing" : ""} ${
                      drag?.kind === "market" && drag.id === p.id ? "opacity-40" : ""
                    }`}
                    title={draggable ? "Prevuci na mesto u timu" : undefined}
                  >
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
                    <span className={`font-display text-lg font-bold ${cantAfford ? "text-bad" : ""}`} title={cantAfford ? "Nemaš dovoljno kredita" : "Cena"}>
                      {Number(p.price).toFixed(2)}
                    </span>
                    <button
                      disabled={disabled}
                      onClick={() => (isCoach ? setCoach(p.id) : add(p.id))}
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-bold text-white transition hover:scale-110 disabled:opacity-30 disabled:hover:scale-100 ${
                        selected ? "bg-good" : replacing ? "bg-accent-2 text-black" : "bg-accent hover:brightness-110"
                      }`}
                      aria-label={replacing ? `Zameni sa ${p.name}` : `Izaberi ${p.name}`}
                      title={
                        selected
                          ? "Već izabran"
                          : replacing
                            ? `Ubaci umesto: ${activeName}`
                            : disabled
                              ? "Tim je pun – klikni igrača u timu pa izaberi zamenu, ili prevuci ovog igrača na mesto"
                              : "Dodaj u tim"
                      }
                    >
                      {selected ? "✓" : replacing ? "⇄" : "+"}
                    </button>
                  </li>
                );
              })}
              {market.length === 0 && <li className="py-6 text-center text-sm text-muted">Nema rezultata.</li>}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}

function MenuItem({ children, onClick, hint, danger }: { children: React.ReactNode; onClick: () => void; hint?: string; danger?: boolean }) {
  return (
    <span
      role="button"
      tabIndex={0}
      title={hint}
      onClick={onClick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onClick())}
      className={`cursor-pointer px-3 py-2 transition ${danger ? "text-bad hover:bg-bad/15" : "hover:bg-accent/15 hover:text-accent-2"}`}
    >
      {children}
    </span>
  );
}

function StatBox({ label, value, tone, tip }: { label: string; value: string; tone?: "bad" | "good"; tip?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface-2/80 px-1 py-0.5 text-center sm:rounded-xl sm:px-2 sm:py-1.5" title={tip}>
      <div className={`font-display text-base font-bold leading-tight sm:text-2xl ${tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : ""}`}>
        {value}
      </div>
      <div className="truncate font-display text-[9px] font-semibold uppercase tracking-wider text-muted sm:text-[11px] sm:tracking-[0.15em]">{label}</div>
    </div>
  );
}
