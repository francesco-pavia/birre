import Link from "next/link";

import { BirreUpHome } from "@/components/birre-up/birre-up-home";

export default function BirreUpPage() {
  return (
    <>
      <Link className="back-link" href="/play/partite">
        ← Partite speciali
      </Link>
      <BirreUpHome />
    </>
  );
}
