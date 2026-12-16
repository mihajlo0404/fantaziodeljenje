import { PageTitle } from "@/components/ui";
import { MgBre } from "./game";

export default function Page() {
  return (
    <>
      <PageTitle kicker="MG bre" sub="Sedam pitanja o Matematičkoj gimnaziji. Što ređi odgovor, više poena: +10, +30, +60 ili +85.">
        Koliko znaš MG?
      </PageTitle>
      <MgBre />
    </>
  );
}
