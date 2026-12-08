import Image from "next/image";
import Link from "next/link";

import { getCronacheNotificationCount } from "@/lib/notifications/in-app";

/** Two compact archive shortcuts below the Home heading, not in the title row. */
export async function HomeShortcuts() {
  const unseen = await getCronacheNotificationCount();

  return (
    <nav className="home-shortcuts" aria-label="Archivi del gruppo">
      <Link
        href="/bacheca"
        className="home-shortcut bacheca-icon"
        aria-label="Apri la Bacheca delle Memorie"
        title="Bacheca delle Memorie"
        data-sfx="bacheca"
      >
        <Image
          className="home-shortcut-art"
          src="/bacheca-icon.webp"
          alt=""
          width={64}
          height={64}
          priority
        />
        <span className="home-shortcut-copy">
          <strong>Bacheca delle Memorie</strong>
          <small>Le foto del gruppo</small>
        </span>
      </Link>

      <Link
        href="/cronache"
        className="home-shortcut cronache-icon"
        aria-label={
          unseen > 0
            ? `Cronache di Birre, ${unseen} ${unseen === 1 ? "nuova cronaca" : "nuove cronache"}`
            : "Apri le Cronache di Birre"
        }
        title="Cronache di Birre"
        data-sfx="journal"
      >
        <Image
          className="home-shortcut-art"
          src="/cronache-icon.webp"
          alt=""
          width={256}
          height={256}
          priority
        />
        <span className="home-shortcut-copy">
          <strong>Cronache di Birre</strong>
          <small>Il diario del gruppo</small>
        </span>
        {unseen > 0 ? (
          <span className="cronache-badge" aria-hidden="true">
            {unseen}
          </span>
        ) : null}
      </Link>
    </nav>
  );
}
