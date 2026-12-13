import type { ReactNode } from "react";

const AVATAR_COLORS = ["#2b59c3", "#c0392b", "#16a085", "#8e44ad", "#d35400", "#2c3e50", "#27ae60", "#b8860b", "#0e7490", "#be185d"];

export const avatarColor = (id: string) =>
  AVATAR_COLORS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_COLORS.length];

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export const lastName = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;

/** Igrač na sceni: krug sa inicijalima, ime, cena i poslednji poeni. */
export function SeatView({
  player,
  pts,
  captain,
  isNew,
  ring = "default",
  coach,
  pulse,
  dim,
  emptyLabel = "Prazno",
  emptyHot,
  menu,
}: {
  player: { id: string; name: string; price: number; subtitle?: string } | null;
  pts?: number | string | null;
  captain?: boolean;
  isNew?: boolean;
  ring?: "default" | "active" | "swap";
  coach?: boolean;
  pulse?: boolean;
  dim?: boolean;
  emptyLabel?: string;
  emptyHot?: boolean;
  menu?: ReactNode;
}) {
  const ringCls = ring === "swap" ? "ring-accent-2" : ring === "active" ? "ring-accent" : coach ? "ring-accent-2" : "ring-white/85";
  return (
    <div className={`relative flex flex-col items-center ${coach ? "w-[120px]" : "w-[92px] sm:w-[110px]"}`}>
      <div className={`flex flex-col items-center ${pulse ? "animate-pulse" : ""}`}>
        {player ? (
          <span
            className={`relative grid place-items-center rounded-full font-display font-extrabold text-white shadow-lg ring-4 transition group-hover:scale-105 group-hover:shadow-xl ${ringCls} ${
              coach ? "h-16 w-16 text-2xl" : "h-14 w-14 text-xl sm:h-16 sm:w-16"
            } ${dim ? "opacity-90" : ""}`}
            style={{ background: coach ? "#1d2a45" : avatarColor(player.id) }}
          >
            {initials(player.name)}
            {captain && (
              <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-accent text-xs font-extrabold">
                K
              </span>
            )}
            {isNew && <span className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full border-2 border-white bg-good" title="Nova izmena" />}
          </span>
        ) : (
          <span
            className={`grid place-items-center rounded-full border-2 border-dashed text-2xl font-bold transition group-hover:scale-105 group-hover:border-accent-2 group-hover:text-accent-2 ${
              coach ? "h-16 w-16" : "h-14 w-14 sm:h-16 sm:w-16"
            } ${emptyHot ? "border-accent-2 bg-black/10 text-accent-2" : "border-white/60 bg-black/15 text-white/80"}`}
          >
            +
          </span>
        )}
        <span className="mt-1.5 w-full truncate rounded bg-[#0b1120]/90 px-1.5 py-0.5 text-center font-display text-xs font-bold uppercase tracking-wide text-white sm:text-sm">
          {player ? (coach ? player.name : lastName(player.name)) : emptyLabel}
        </span>
        {player && (
          <span className="mt-0.5 flex w-full justify-between gap-1 rounded bg-white/90 px-1.5 text-[11px] font-semibold text-[#0b1120]">
            <span>{Number(player.price).toFixed(1)}</span>
            <span className="text-black/60">{pts == null ? "–" : typeof pts === "string" ? pts : `${pts} pt`}</span>
          </span>
        )}
      </div>
      {menu}
    </div>
  );
}
