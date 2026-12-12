import { Suspense } from "react";
import { Card, Flash, PageTitle, btnCls, inputCls } from "@/components/ui";
import { joinLeague } from "../lige/actions";

async function Messages({ searchParams }: { searchParams: PageProps<"/pridruzi">["searchParams"] }) {
  const sp = await searchParams;
  return <Flash error={sp.greska} />;
}

export default function Page({ searchParams }: PageProps<"/pridruzi">) {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle kicker="Pridruži se" sub="Unesi kod od 8 znakova koji ti je poslao osnivač lige.">
        Uđi u ligu
      </PageTitle>
      <Suspense fallback={null}>
        <Messages searchParams={searchParams} />
      </Suspense>
      <Card>
        <form action={joinLeague} className="space-y-3">
          <input type="hidden" name="back" value="/pridruzi" />
          <input
            name="code"
            required
            maxLength={40}
            placeholder="KOD LIGE"
            autoComplete="off"
            className={`${inputCls} text-center font-display text-3xl font-bold uppercase tracking-[0.3em]`}
          />
          <input name="team_name" maxLength={40} placeholder="Naziv tvog tima (opciono)" className={inputCls} />
          <button className={`${btnCls} w-full`}>Uđi u ligu</button>
        </form>
      </Card>
    </div>
  );
}
