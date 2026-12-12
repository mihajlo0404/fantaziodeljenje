import type { CSSProperties, ReactNode } from "react";
import type { SceneKind } from "@/lib/themes";

// Kako izgleda koja scena: da li starteri sede za stolovima i da li se crtaju linije terena.
// coachSide: trener stoji sa strane terena, a klupa je ispod terena (košarka).
const SCENE: Record<SceneKind, { desks: boolean; overlay?: "court" | "pitch"; coachSide?: boolean }> = {
  classroom: { desks: true },
  court: { desks: false, overlay: "court", coachSide: true },
  pitch: { desks: false, overlay: "pitch" },
  office: { desks: true },
  arena: { desks: true },
  stage: { desks: false },
  kitchen: { desks: true },
  track: { desks: false },
  chess: { desks: true },
};

const chunk = <T,>(arr: T[], size: number) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, k) => arr.slice(k * size, k * size + size));

function Overlay({ kind }: { kind: "court" | "pitch" }) {
  const stroke = { stroke: "rgb(255 255 255 / 0.75)", strokeWidth: 2, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <rect x="3" y="3" width="94" height="94" {...stroke} />
      {kind === "court" ? (
        <>
          <rect x="36" y="3" width="28" height="30" {...stroke} style={{ fill: "rgb(255 107 0 / 0.18)" }} />
          <path d="M 36 33 A 14 9 0 0 0 64 33" {...stroke} />
          <path d="M 8 3 L 8 18 A 42 36 0 0 0 92 18 L 92 3" {...stroke} />
          <path d="M 35 97 A 15 10 0 0 1 65 97" {...stroke} />
        </>
      ) : (
        <>
          <rect x="25" y="3" width="50" height="20" {...stroke} />
          <rect x="38" y="3" width="24" height="8" {...stroke} />
          <path d="M 40 23 A 10 6 0 0 0 60 23" {...stroke} />
          <path d="M 3 97 L 97 97" {...stroke} />
          <path d="M 35 97 A 15 12 0 0 1 65 97" {...stroke} />
        </>
      )}
    </svg>
  );
}

/** "Teren": gornji natpis, trener sa svojim nameštajem, starteri i rezerve. */
export function Scene({
  scene,
  header,
  coach,
  startersLabel,
  benchLabel,
  starters,
  bench,
  footer,
  accent,
}: {
  scene: SceneKind;
  header: ReactNode;
  coach?: ReactNode;
  startersLabel: string;
  benchLabel: string;
  starters: ReactNode[];
  bench: ReactNode[];
  footer?: ReactNode;
  accent?: string | null;
}) {
  const cfg = SCENE[scene];
  const style = accent ? ({ borderColor: `${accent}88` } as CSSProperties) : undefined;

  const group = (nodes: ReactNode[], dim = false) =>
    cfg.desks ? (
      <div className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-6 sm:gap-x-12">
        {chunk(nodes, 2).map((pair, k) => (
          <div key={k} className={`flex flex-col items-center ${dim ? "opacity-95" : ""}`}>
            <div className={`furn furn-${scene} w-[190px] sm:w-[240px] ${dim ? "saturate-50" : ""}`} />
            <div className="mt-2 flex gap-3 sm:gap-5">{pair}</div>
          </div>
        ))}
      </div>
    ) : (
      <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-5 sm:gap-x-8">{nodes}</div>
    );

  if (cfg.coachSide) {
    return (
      <div className={`scene scene-${scene} select-none`} style={style}>
        <div className="relative px-3 pb-6 sm:px-6">
          {cfg.overlay && <Overlay kind={cfg.overlay} />}
          <div className="relative">
            <div className={`head head-${scene} text-base sm:text-lg`}>{header}</div>
            <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                <p className="text-center"><span className="zone-label">{startersLabel}</span></p>
                <div className="mx-auto mt-3 flex max-w-[400px] flex-wrap justify-center gap-x-4 gap-y-5 sm:gap-x-6">{starters}</div>
              </div>
              {coach && (
                <div className="sideline-coach flex min-w-44 shrink-0 flex-col items-center rounded-xl px-2 py-3">{coach}</div>
              )}
            </div>
          </div>
        </div>
        {bench.length > 0 && (
          <div className="sideline px-3 pb-6 pt-4 sm:px-6">
            <p className="text-center"><span className="zone-label">{benchLabel}</span></p>
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-5 sm:gap-x-6">{bench}</div>
            <div className="furn furn-bench mx-auto mt-3 h-4! w-full max-w-[560px]" />
          </div>
        )}
        {footer && <div className="px-3 pb-6 sm:px-6">{footer}</div>}
      </div>
    );
  }

  return (
    <div className={`scene scene-${scene} select-none px-3 pb-6 sm:px-6`} style={style}>
      {cfg.overlay && <Overlay kind={cfg.overlay} />}
      <div className="relative">
        <div className={`head head-${scene} text-base sm:text-lg`}>{header}</div>

        {coach && <div className="mx-auto mt-5 flex w-fit min-w-56 flex-col items-center sm:min-w-64">{coach}</div>}

        <p className="mt-7 text-center"><span className="zone-label">{startersLabel}</span></p>
        {group(starters)}

        {bench.length > 0 && (
          <>
            <p className="mt-8 text-center"><span className="zone-label">{benchLabel}</span></p>
            {group(bench, true)}
          </>
        )}
        {footer}
      </div>
    </div>
  );
}

/** Nameštaj ispod trenera (katedra, klupa, pult…). */
export function CoachFurniture({ scene }: { scene: SceneKind }) {
  return <div className={`furn-coach furn-coach-${scene} mt-2 w-full`} />;
}
