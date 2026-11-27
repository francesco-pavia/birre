"use client";

import { useEffect } from "react";

import {
  isSoundEffect,
  playSound,
  preloadSounds,
  resumeSoundContext,
} from "@/lib/ui/sound-effects";

/**
 * Mounted once in the root layout. One delegated listener owns click and
 * navigation sounds; semantic moments call playSound() through small hooks.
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
      if (marked) {
        const value = marked.dataset.sfx;
        if (!value || value === "off") return;
        if (isSoundEffect(value)) playSound(value);
        return;
      }
      // Submit/Salva gets its own soft mechanical tick on press; the
      // confirmation or error effect still follows the action result.
      if (control instanceof HTMLButtonElement && control.type === "submit") {
        playSound("submit");
        return;
      }
      if (target.closest("button.button, a.button")) playSound("click");
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  return null;
}
