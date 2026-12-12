"use client";

import { useState } from "react";

/** Kod lige + dugme za kopiranje linka poziva (/pridruzi/KOD). */
export function CopyInvite({ code }: { code: string }) {
  const [copied, setCopied] = useState<"link" | "code" | null>(null);

  async function copy(kind: "link" | "code") {
    const text = kind === "link" ? `${window.location.origin}/pridruzi/${code}` : code;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt("Kopiraj:", text);
    }
    setCopied(kind);
    setTimeout(() => setCopied(null), 1800);
  }

  async function share() {
    const url = `${window.location.origin}/pridruzi/${code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Uđi u moju fantasy ligu", text: `Kod lige: ${code}`, url });
        return;
      } catch {
        /* korisnik otkazao */
      }
    }
    copy("link");
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => copy("code")}
        className="w-full rounded-xl border-2 border-dashed border-accent/60 bg-accent/10 py-3 text-center font-display text-3xl font-extrabold tracking-[0.3em] text-accent hover:bg-accent/15"
        title="Kopiraj kod"
      >
        {code}
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={share}
          className="rounded-lg bg-accent px-3 py-2 font-display text-sm font-bold uppercase tracking-wider text-white hover:brightness-110"
        >
          {copied === "link" ? "Link kopiran ✓" : "Pošalji link"}
        </button>
        <button
          type="button"
          onClick={() => copy("code")}
          className="rounded-lg border border-line px-3 py-2 font-display text-sm font-bold uppercase tracking-wider hover:bg-white/5"
        >
          {copied === "code" ? "Kod kopiran ✓" : "Kopiraj kod"}
        </button>
      </div>
    </div>
  );
}
