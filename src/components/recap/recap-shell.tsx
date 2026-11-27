"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Shared full-screen shell for every opening recap screen. */
export function RecapShell({
  eyebrow,
  title,
  busy,
  onContinue,
  children,
}: {
  eyebrow: string;
  title: string;
  busy: boolean;
  onContinue: () => void;
  children: ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    buttonRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div className="recap-overlay" role="dialog" aria-modal="true" aria-labelledby="recap-title">
      <div className="recap-scroll">
        <header className="recap-head">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="recap-title">{title}</h1>
        </header>
        {children}
      </div>
      <div className="recap-footer">
        <button
          ref={buttonRef}
          className="button button-dark recap-continue"
          type="button"
          data-sfx="achievement"
          onClick={onContinue}
          disabled={busy}
        >
          Continua
        </button>
      </div>
    </div>
  );
}
