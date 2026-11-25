"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { playSettingsClick } from "@/lib/ui/navigation-sound";

/** Impostazioni link with a decorative click sound and no extra behaviour. */
export function SettingsLink({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    playSettingsClick();
  }

  return (
    <Link href="/profile/impostazioni" className={className} onClick={handleClick}>
      {children}
    </Link>
  );
}
