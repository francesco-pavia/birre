"use client";

import Link from "next/link";
import type { MouseEvent } from "react";

/**
 * Leaves a live Birrevision room with a full document navigation so Realtime
 * subscriptions, audio playback and deadline timers are torn down cleanly
 * instead of racing with client-side router refreshes.
 */
export function BirrevisionBackLink() {
  const leave = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    window.location.assign("/play/birrevision");
  };

  return (
    <Link className="back-link" href="/play/birrevision" prefetch={false} onClick={leave}>
      ← Torna a Birrevision
    </Link>
  );
}
