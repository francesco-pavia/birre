"use client";

import { useEffect, useState } from "react";

const MIN_VISIBLE_MS = 500;
const FADE_MS = 300;

/** Branded overlay shown only on a cold start; see the inline script in layout.tsx. */
export function BootSplash() {
  const [hiding, setHiding] = useState(false);

  useEffect(() => {
    if (document.documentElement.getAttribute("data-boot") !== "1") return;

    const startedAt = performance.now();
    let frameId = 0;
    let hideTimer = 0;
    let removeTimer = 0;

    const finish = () => {
      const remaining = Math.max(0, MIN_VISIBLE_MS - (performance.now() - startedAt));
      hideTimer = window.setTimeout(() => {
        setHiding(true);
        removeTimer = window.setTimeout(() => {
          document.documentElement.removeAttribute("data-boot");
          try {
            sessionStorage.setItem("birre-booted", "1");
          } catch {
            // Storage can be blocked; the splash simply reappears next launch.
          }
          window.dispatchEvent(new CustomEvent("birre:boot-complete"));
        }, FADE_MS);
      }, remaining);
    };

    frameId = requestAnimationFrame(() => {
      frameId = requestAnimationFrame(finish);
    });

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(hideTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  return (
    <div className={`boot-splash${hiding ? " hiding" : ""}`} aria-hidden="true">
      <div className="boot-emblem">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="boot-mark" src="/birre-logo.png" alt="" width={96} height={96} />
      </div>
    </div>
  );
}
