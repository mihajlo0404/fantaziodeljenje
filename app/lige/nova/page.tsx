import { Suspense } from "react";
import { Flash, PageTitle } from "@/components/ui";
import { CreateLeagueForm } from "./form";

async function Messages({ searchParams }: { searchParams: PageProps<"/lige/nova">["searchParams"] }) {
  const sp = await searchParams;
  return <Flash error={sp.greska} />;
}

export default function Page({ searchParams }: PageProps<"/lige/nova">) {
  return (
    <>
      <PageTitle kicker="Nova liga" sub="Izaberi aktivnost, daj ligi ime i pozovi društvo. Sve se kasnije može menjati.">
        Napravi svoju ligu
      </PageTitle>
      <Suspense fallback={null}>
        <Messages searchParams={searchParams} />
      </Suspense>
      <CreateLeagueForm />
    </>
  );
}
