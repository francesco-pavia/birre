import Link from "next/link";

import { PhotoBoard } from "@/components/bacheca/photo-board";
import { PhotoUpload } from "@/components/bacheca/photo-upload";
import { PageHeading } from "@/components/ui";
import { requireMember } from "@/lib/auth/identity";
import { getBachecaPhotos } from "@/lib/bacheca/data";

export const metadata = { title: "Bacheca delle Memorie · Birre Calde" };

export default async function BachecaPage() {
  const identity = await requireMember();
  const canDeleteAny =
    identity.membership.role === "creator" || identity.membership.role === "admin";
  const groups = await getBachecaPhotos(identity.userId, canDeleteAny);

  return (
    <>
      <PageHeading
        eyebrow="I ricordi del gruppo"
        title="Bacheca delle Memorie"
      />
      <Link className="back-link" href="/">
        ← Torna alla Home
      </Link>
      <PhotoUpload />
      <PhotoBoard groups={groups} />
    </>
  );
}
