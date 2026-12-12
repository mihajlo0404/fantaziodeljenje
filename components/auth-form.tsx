import Link from "next/link";
import { Suspense } from "react";
import { Card, Flash, btnCls, inputCls } from "@/components/ui";
import { signIn, signUp } from "@/app/(auth)/actions";
import { THEMES } from "@/lib/themes";

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Body({ mode, searchParams }: { mode: "login" | "register"; searchParams: SP }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  const q = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
  const fromInvite = next.startsWith("/pridruzi");

  return (
    <>
      {fromInvite && (
        <p className="mb-4 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
          Pozvan si u ligu! {mode === "login" ? "Prijavi se" : "Napravi nalog"} i odmah ulaziš.
        </p>
      )}
      <Flash error={sp.greska} ok={sp.ok} />
      <Card>
        <form action={mode === "login" ? signIn : signUp} className="space-y-3">
          <input type="hidden" name="next" value={next} />
          {mode === "register" && <input name="display_name" required placeholder="Ime i prezime" className={inputCls} />}
          <input name="email" type="email" required placeholder="Email" autoComplete="email" className={inputCls} />
          <input
            name="password"
            type="password"
            required
            minLength={mode === "register" ? 6 : undefined}
            placeholder={mode === "register" ? "Lozinka (bar 6 karaktera)" : "Lozinka"}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            className={inputCls}
          />
          <button className={`${btnCls} w-full`}>{mode === "login" ? "Prijavi se" : "Napravi nalog"}</button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-muted">
        {mode === "login" ? (
          <>Nemaš nalog? <Link href={`/registracija${q}`} className="font-semibold text-accent">Registruj se</Link></>
        ) : (
          <>Već imaš nalog? <Link href={`/prijava${q}`} className="font-semibold text-accent">Prijavi se</Link></>
        )}
      </p>
    </>
  );
}

export function AuthPage({ mode, searchParams }: { mode: "login" | "register"; searchParams: SP }) {
  return (
    <div className="grid items-center gap-10 py-4 lg:grid-cols-2 lg:py-10">
      <div className="hidden lg:block">
        <p className="font-display text-sm font-semibold uppercase tracking-[0.25em] text-accent">Fantasy za svako društvo</p>
        <h1 className="mt-2 font-display text-7xl font-extrabold uppercase leading-[0.88] tracking-tight">
          Napravi<br />svoju <span className="text-accent">ligu</span>
        </h1>
        <p className="mt-4 max-w-md text-muted">
          Odeljenje, ekipa iz kraja, kancelarija ili bend: dodaj svoje igrače, pozovi prijatelje i takmičite se ko bolje
          sastavlja tim.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <span key={t.id} className="rounded-full border border-line bg-surface px-3 py-1 text-sm">
              {t.icon} {t.name}
            </span>
          ))}
        </div>
      </div>
      <div className="mx-auto w-full max-w-sm">
        <h1 className="mb-6 text-center font-display text-5xl font-extrabold uppercase tracking-tight">
          {mode === "login" ? "Prijava" : "Registracija"}
        </h1>
        <Suspense fallback={null}>
          <Body mode={mode} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
