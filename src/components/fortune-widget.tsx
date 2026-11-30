"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { FormatMotif } from "@/components/format-motif";
import { formatCooldown } from "@/lib/fortune/format";

/**
 * Home tile for the daily wheel. The server supplies the authoritative
 * next-spin instant; a local timer flips the state when the cooldown expires
 * without waiting for a reload.
 */
export function FortuneWidget({ nextSpinAt }: { nextSpinAt: string | null }) {
  const router = useRouter();
  const [available, setAvailable] = useState(!nextSpinAt);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!nextSpinAt) return;
    const end = new Date(nextSpinAt).getTime();
    if (!Number.isFinite(end)) return;

    let refreshed = false;
    const update = () => {
      const left = Math.max(0, end - Date.now());
      setRemaining(left);
      setAvailable(left === 0);
      if (left === 0 && !refreshed) {
        refreshed = true;
        router.refresh();
      }
      return left > 0;
    };

    if (!update()) return;
    const timer = window.setInterval(() => {
      if (!update()) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [nextSpinAt, router]);

  return (
    <Link
      className={`panel fortune-widget${available ? " is-available" : ""}`}
      href="/ruota"
      data-sfx="click"
    >
      <span className="eyebrow">RUOTA DELLA FORTUNA</span>
      <span className="fortune-widget-art" aria-hidden="true">
        {available ? <span className="fortune-aura" /> : null}
        <FormatMotif kind="wheel" />
      </span>
      {available ? (
        <>
          <strong className="fortune-widget-status">Giro disponibile!</strong>
          <small className="fortune-widget-note">Tenta la sorte: un giro ogni 24 ore</small>
        </>
      ) : (
        <>
          <strong className="fortune-widget-status fortune-countdown">
            {formatCooldown(remaining ?? 0)}
          </strong>
          <small className="fortune-widget-note">Prossimo giro · rivedi il risultato</small>
        </>
      )}
    </Link>
  );
}
