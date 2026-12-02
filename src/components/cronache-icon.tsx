import Link from "next/link";

import { getCronacheNotificationCount } from "@/lib/notifications/in-app";

/** Compact journal button shown to the left of the Home season insignia. */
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
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 6.2C9.8 4.7 7.3 4.2 4 4.4v13.2c3.3-.2 5.8.3 8 1.8 2.2-1.5 4.7-2 8-1.8V4.4c-3.3-.2-5.8.3-8 1.8Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M12 6.2v13.2" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M6.4 8.6h3.2M6.4 11.2h3.2M14.4 8.6h3.2M14.4 11.2h3.2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity=".65"
        />
      </svg>
      {unseen > 0 ? (
        <span className="cronache-badge" aria-hidden="true">
          {unseen}
        </span>
      ) : null}
    </Link>
  );
}
