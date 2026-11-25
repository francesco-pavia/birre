"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { markAdminReviewsSeen } from "@/app/(main)/admin/actions";

/** Clears the Gestione review badge when an admin opens the section. */
export function AdminReviewsReadMarker() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void markAdminReviewsSeen().then(() => {
      if (active) router.refresh();
    });
    return () => {
      active = false;
    };
  }, [router]);

  return null;
}
