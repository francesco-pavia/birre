"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { markRecapViewed } from "@/lib/recap/actions";
import type { RecapData } from "@/lib/recap/types";
import { APP_READY_EVENT } from "@/lib/ui/birre-reward";
import { playSound } from "@/lib/ui/sound-effects";

import { RECAP_COPY, RecapContent } from "./recap-content";
import { RecapShell } from "./recap-shell";

const BOOT_ATTRIBUTE = "data-boot";
const BOOT_EVENT = "birre:boot-complete";

function subscribeToBoot(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  if (!document.documentElement.hasAttribute(BOOT_ATTRIBUTE)) return () => {};

  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [BOOT_ATTRIBUTE],
  });
  window.addEventListener(BOOT_EVENT, onChange);

  return () => {
    observer.disconnect();
    window.removeEventListener(BOOT_EVENT, onChange);
  };
}

function bootFinished() {
  return (
    typeof window !== "undefined" &&
    !document.documentElement.hasAttribute(BOOT_ATTRIBUTE)
  );
}

function bootFinishedOnServer() {
  return false;
}

/**
 * Shows pending recaps one at a time, only after the cold-start icon animation
 * has finished. The queue is captured once so server revalidation between
 * screens cannot interrupt an in-progress sequence.
 */
export function RecapGate({ recaps }: { recaps: RecapData[] }) {
  const router = useRouter();
  const [queue] = useState(recaps);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const ready = useSyncExternalStore(
    subscribeToBoot,
    bootFinished,
    bootFinishedOnServer,
  );
  const celebrated = useRef<number | null>(null);
  const appReadyAnnounced = useRef(false);

  useEffect(() => {
    if (!ready || index >= queue.length || celebrated.current === index) return;
    celebrated.current = index;
    playSound();
  }, [ready, index, queue.length]);

  useEffect(() => {
    if (!ready || index < queue.length || appReadyAnnounced.current) return;
    appReadyAnnounced.current = true;
    // Let every layout-level listener mount before announcing readiness.
    window.setTimeout(() => window.dispatchEvent(new CustomEvent(APP_READY_EVENT)), 0);
  }, [ready, index, queue.length]);

  if (!ready || index >= queue.length) return null;

  const recap = queue[index];
  const copy = RECAP_COPY[recap.kind];

  const handleContinue = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markRecapViewed(recap.kind, recap.periodKey);
    } catch {
      // Even if storage fails, Continua must never trap the member in the recap.
    }
    const next = index + 1;
    setIndex(next);
    setBusy(false);
    if (next >= queue.length) router.refresh();
  };

  return (
    <RecapShell
      eyebrow={copy.eyebrow}
      title={copy.title}
      busy={busy}
      onContinue={handleContinue}
    >
      <RecapContent recap={recap} />
    </RecapShell>
  );
}
