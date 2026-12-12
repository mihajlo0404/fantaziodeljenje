import { Suspense } from "react";
import { ManageTabs } from "./tabs";

// Pristup proverava svaka stranica (requireLeagueAdmin), a svaku izmenu i RLS u bazi.
export default function ManageLayout({ children }: LayoutProps<"/liga/[id]/upravljanje">) {
  return (
    <>
      <Suspense fallback={<div className="mb-5 h-9" />}>
        <ManageTabs />
      </Suspense>
      {children}
    </>
  );
}
