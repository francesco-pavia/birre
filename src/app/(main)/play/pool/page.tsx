import Link from "next/link";

import { MyPoolPanel } from "@/components/pool-manager";
import { PageHeading } from "@/components/ui";
import { getMyPoolEntries } from "@/lib/pool/data";

export default async function PoolPage() {
  const entries = await getMyPoolEntries();

  return (
    <>
      <PageHeading eyebrow="GIOCA · IL TUO CONTRIBUTO" title="Il tuo pool" />
      <Link className="back-link" href="/play">
        ← Torna a Gioca
      </Link>
      <MyPoolPanel entries={entries} />
    </>
  );
}
