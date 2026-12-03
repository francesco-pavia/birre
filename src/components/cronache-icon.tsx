import Image from "next/image";
import Link from "next/link";

import { getCronacheNotificationCount } from "@/lib/notifications/in-app";

/** Compact illustrated journal button shown left of the Home season insignia. */
export async function CronacheIcon() {
  const unseen = await getCronacheNotificationCount();

  return (
    <Link
      href="/cronache"
      className="cronache-icon"
      aria-label={
        unseen > 0
          ? `Cronache di Birre, ${unseen} ${unseen === 1 ? "nuova cronaca" : "nuove cronache"}`
          : "Apri le Cronache di Birre"
      }
      title="Cronache di Birre"
      data-sfx="journal"
    >
      <Image
        className="cronache-icon-image"
        src="/cronache-icon.webp"
        alt=""
        width={256}
        height={256}
        priority
      />
      {unseen > 0 ? (
        <span className="cronache-badge" aria-hidden="true">
          {unseen}
        </span>
      ) : null}
    </Link>
  );
}
