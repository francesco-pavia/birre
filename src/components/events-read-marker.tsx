"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { markEventsSeen } from "@/lib/events/actions";

/** Clears the Eventi badge when the member actually opens the section. */
export function EventsReadMarker() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void markEventsSeen().then(() => {
      if (active) router.refresh();
    });
    return () => {
      active = false;
    };
  }, [router]);

  return null;
}
