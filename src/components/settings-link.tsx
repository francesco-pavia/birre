"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Impostazioni link with a mechanical gear sound and no extra behaviour. */
export function SettingsLink({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link href="/profile/impostazioni" className={className} data-sfx="gear">
      {children}
    </Link>
  );
}
