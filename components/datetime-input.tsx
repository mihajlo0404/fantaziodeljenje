"use client";

import { useEffect, useState } from "react";

/**
 * datetime-local polje u lokalnom vremenu korisnika; na server šalje ISO (UTC)
 * kroz skriveno polje, pa vremenska zona servera nije bitna.
 */
export function DateTimeInput({ name, defaultIso, className }: { name: string; defaultIso?: string; className?: string }) {
  const [local, setLocal] = useState("");

  useEffect(() => {
    if (!defaultIso) return;
    const d = new Date(defaultIso);
    const pad = (n: number) => String(n).padStart(2, "0");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- vreme zavisi od zone pregledača
    setLocal(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
  }, [defaultIso]);

  const iso = local ? new Date(local).toISOString() : "";

  return (
    <>
      <input
        type="datetime-local"
        required
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        className={className}
      />
      <input type="hidden" name={name} value={iso} />
    </>
  );
}
