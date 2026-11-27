"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Impostazioni link with the navigation sound and no extra behaviour. */
export function SettingsLink({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link href="/profile/impostazioni" className={className} data-sfx="navigate">
      {children}
    </Link>
  );
}
