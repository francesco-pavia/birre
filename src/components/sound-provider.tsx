"use client";

import { useEffect } from "react";

import { playSound, preloadSounds, resumeSoundContext } from "@/lib/ui/sound-effects";

/**
 * Mounted once in the root layout. One delegated listener plays the same soft
 * tick for button presses and explicitly marked navigation links. Semantic
 * hooks reuse the same service for action results.
 */
export function SoundProvider() {
  useEffect(() => {
    preloadSounds();

    function handleClick(event: MouseEvent) {
      // Do not bail on defaultPrevented: Next's <Link> and our navigation hook
      // preventDefault for client-side routing before this document listener runs.
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;

      const control = target.closest<HTMLElement>("button, a");
      if (!control || control.hasAttribute("disabled")) return;
      if (control.getAttribute("aria-disabled") === "true") return;

      // Unlock audio in the same user gesture, then apply the mapping.
      resumeSoundContext();

      const marked = target.closest<HTMLElement>("[data-sfx]");
      if (marked?.dataset.sfx === "off") return;
      if (marked || target.closest("button.button, a.button")) playSound();
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  return null;
}
