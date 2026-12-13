import { Suspense } from "react";
import { Flash, Loading } from "@/components/ui";
import { formKey, requireLeagueAdmin } from "@/lib/data";
import { LookForm } from "./form";

async function Look({ params, searchParams }: PageProps<"/liga/[id]/upravljanje/izgled">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { league, labels, scene } = await requireLeagueAdmin(id);
  return (
    <>
      <Flash error={sp.greska} ok={sp.ok} />
      <LookForm key={formKey(league.theme, scene, league.accent, labels)} leagueId={id} themeId={league.theme} scene={scene} accent={league.accent ?? "#ff6b00"} labels={labels} />
    </>
  );
}

export default function Page(props: PageProps<"/liga/[id]/upravljanje/izgled">) {
  return (
    <Suspense fallback={<Loading />}>
      <Look {...props} />
    </Suspense>
  );
}
