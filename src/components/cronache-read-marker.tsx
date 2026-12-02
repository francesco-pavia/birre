"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { markCronacheSeen } from "@/lib/cronache/actions";

/** Clears the journal icon badge when a member opens the archive. */
export function CronacheReadMarker() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void markCronacheSeen().then(() => {
      if (active) router.refresh();
    });
    return () => {
      active = false;
    };
  }, [router]);

  return null;
}
