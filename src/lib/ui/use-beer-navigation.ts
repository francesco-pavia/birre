"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { MouseEvent } from "react";

import { playNavClick } from "@/lib/ui/navigation-sound";

/** Phases of the beer-glass page transition. */
export type BeerPhase = "idle" | "pouring" | "waiting" | "leaving";

/** The pour, foam overflow and settle finish just before the route is pushed. */
const POUR_MS = 1450;
/** Reduced motion shows a static full glass only long enough to feel intentional. */
const REDUCED_POUR_MS = 180;
const FADE_MS = 220;
const GRACE_MS = 50;
/** Never leave the overlay stuck if a navigation fails or redirects elsewhere. */
const MAX_WAIT_MS = 6000;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Delays a primary-navigation route change until the beer glass is full, then
 * holds the full glass until the destination has committed. Used by the shell;
 * the overlay itself is a separate, reusable presentational component.
 */
export function useBeerNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<BeerPhase>("idle");
  const [target, setTarget] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const busy = useRef(false);
  const pourTimer = useRef(0);
  const graceTimer = useRef(0);
  const fadeTimer = useRef(0);
  const safetyTimer = useRef(0);

  const clearTimers = useCallback(() => {
    window.clearTimeout(pourTimer.current);
    window.clearTimeout(graceTimer.current);
    window.clearTimeout(fadeTimer.current);
    window.clearTimeout(safetyTimer.current);
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    busy.current = false;
    setPhase("idle");
    setTarget(null);
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  // Suppress the route logo while the beer transition owns the screen.
  useEffect(() => {
    if (phase === "idle") {
      document.documentElement.removeAttribute("data-beer-transition");
      return;
    }
    document.documentElement.setAttribute("data-beer-transition", "1");
  }, [phase]);

  useEffect(
    () => () => document.documentElement.removeAttribute("data-beer-transition"),
    [],
  );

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
        event.altKey ||
        busy.current ||
        pathname === href
      ) {
        return;
      }

      event.preventDefault();
      busy.current = true;
      setTarget(href);
      setPhase("pouring");

      const pourMs = prefersReducedMotion() ? REDUCED_POUR_MS : POUR_MS;
      pourTimer.current = window.setTimeout(() => {
        setPhase("waiting");
        startTransition(() => router.push(href));
      }, pourMs);
      safetyTimer.current = window.setTimeout(reset, pourMs + MAX_WAIT_MS);
    },
    [pathname, reset, router],
  );

  useEffect(() => {
    if (phase !== "waiting" || !target || pathname !== target || isPending) return;

    // A frame of slack lets the newly committed page paint before the overlay goes.
    graceTimer.current = window.setTimeout(() => {
      setPhase("leaving");
      fadeTimer.current = window.setTimeout(reset, FADE_MS);
    }, GRACE_MS);

    return () => window.clearTimeout(graceTimer.current);
  }, [phase, target, pathname, isPending, reset]);

  return { phase, navigate };
}
