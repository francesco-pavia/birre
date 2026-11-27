"use client";

import { useEffect } from "react";

import {
  getMusicPlayer,
  getMusicSnapshot,
  resumeMusicContext,
} from "@/lib/ui/background-music";

/** Mounted once in the root layout so music survives client-side navigation. */
export function BackgroundMusic() {
  useEffect(() => {
    const audio = getMusicPlayer();
    if (!audio) return;

    if (getMusicSnapshot()) {
      void audio.play().catch(() => {
        // Browsers may still require a fresh gesture after a reload.
      });
    }

    function onVisibilityChange() {
      if (!audio) return;
      if (document.hidden) {
        audio.pause();
      } else if (getMusicSnapshot()) {
        resumeMusicContext();
        void audio.play().catch(() => {});
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  return null;
}
