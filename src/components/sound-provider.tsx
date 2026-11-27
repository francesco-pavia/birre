"use client";

import { useEffect } from "react";

import {
  isSoundEffect,
  playSound,
  preloadSounds,
  resumeSoundContext,
} from "@/lib/ui/sound-effects";

/**
 * Mounted once in the root layout. One delegated listener covers button-like
 * controls, links, collapsible summaries and choice options. Specific moments
 * use a `data-sfx` marker to opt into the achievement bell instead of the tick.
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

      const marked = target.closest<HTMLElement>("[data-sfx]");
      if (marked?.dataset.sfx === "off") return;
      if (marked) {
        resumeSoundContext();
        const value = marked.dataset.sfx;
        playSound(value && isSoundEffect(value) ? value : "click");
        return;
      }

      const control = target.closest<HTMLElement>("button, a");
      if (control?.hasAttribute("disabled")) return;
      if (control?.getAttribute("aria-disabled") === "true") return;

      const soundTarget = target.closest(
        "button.button, a.button, summary, .play-panel, .text-link, .poll-option, .rsvp-option",
      );
      if (!soundTarget) return;

      // Unlock audio in the same user gesture before playing.
      resumeSoundContext();
      playSound();
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  return null;
}
