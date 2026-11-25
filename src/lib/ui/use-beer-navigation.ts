"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";

import { playNavClick } from "@/lib/ui/navigation-sound";

/** Phases of the beer-glass page transition. */
export type BeerPhase = "idle" | "pouring" | "leaving";

/** The pour, foam overflow and settle finish just before the overlay fades. */
const POUR_MS = 1450;
/** Reduced motion shows a static full mug only long enough to feel intentional. */
const REDUCED_POUR_MS = 180;
const FADE_MS = 140;
/** Never leave the overlay stuck if a navigation fails or redirects elsewhere. */
const MAX_WAIT_MS = 6000;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Runs the destination navigation behind the beer overlay, then reveals the new
 * page as soon as the pour finishes and the route has committed. Used by the
 * shell; the overlay itself is a separate, reusable presentational component.
 */
export function useBeerNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [poured, setPoured] = useState(false);

  const busy = useRef(false);
  const pourTimer = useRef(0);
  const fadeTimer = useRef(0);
  const safetyTimer = useRef(0);

  const clearTimers = useCallback(() => {
    window.clearTimeout(pourTimer.current);
    window.clearTimeout(fadeTimer.current);
    window.clearTimeout(safetyTimer.current);
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    busy.current = false;
    setActive(false);
    setTarget(null);
    setPoured(false);
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const navigate = useCallback(
    (href: string, event: MouseEvent<HTMLAnchorElement>) => {
      playNavClick();

      // Preserve native Link behaviour for new tabs, downloads and modified clicks.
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

      // Block repeat taps on the nav, including Next's own Link navigation.
      if (busy.current || pathname === href) {
        event.preventDefault();
        return;
      }

      event.preventDefault();
      busy.current = true;
      setTarget(href);
      setPoured(false);
      setActive(true);

      // Navigate behind the overlay so the page is ready when the pour ends.
      router.push(href);

      const pourMs = prefersReducedMotion() ? REDUCED_POUR_MS : POUR_MS;
      pourTimer.current = window.setTimeout(() => setPoured(true), pourMs);
      safetyTimer.current = window.setTimeout(reset, pourMs + MAX_WAIT_MS);
    },
    [pathname, reset, router],
  );

  // The leaving phase is derived so no effect needs to set state synchronously.
  const leaving = active && poured && !!target && pathname === target;
  const phase: BeerPhase = !active ? "idle" : leaving ? "leaving" : "pouring";

  useEffect(() => {
    if (!leaving) return;
    fadeTimer.current = window.setTimeout(reset, FADE_MS);
    return () => window.clearTimeout(fadeTimer.current);
  }, [leaving, reset]);

  return { phase, navigate };
}
