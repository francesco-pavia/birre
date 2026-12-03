"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";

import { spinFortuneWheel } from "@/lib/fortune/actions";
import {
  FORTUNE_SEGMENTS,
  SEGMENT_COLORS,
  formatCooldown,
  fortuneMessage,
} from "@/lib/fortune/format";
import type { FortuneResult, FortuneSpin } from "@/lib/fortune/types";
import { celebrateBirre } from "@/lib/ui/birre-reward";
import { playSound, resumeSoundContext } from "@/lib/ui/sound-effects";

const SEGMENT_ANGLE = 360 / FORTUNE_SEGMENTS.length;
const FULL_TURNS = 6;

function targetAngle(segmentIndex: number): number {
  return (360 - (segmentIndex * SEGMENT_ANGLE + SEGMENT_ANGLE / 2)) % 360;
}

function segmentIndexFor(outcome: FortuneSpin["outcome"]): number {
  const index = FORTUNE_SEGMENTS.findIndex((segment) => segment.outcome === outcome);
  return index < 0 ? 0 : index;
}

const CONFETTI = Array.from({ length: 16 }, (_, index) => ({
  x: ((index * 47) % 160) - 80,
  y: -30 - ((index * 31) % 90),
  delay: `${(index % 6) * 90}ms`,
}));

/**
 * The backend returns both the outcome and its slice; the animation is only a
 * visual path to that predetermined slice and can never change the prize.
 */
export function FortuneWheel({
  balance,
  lastSpin,
  initiallyAvailable,
}: {
  balance: number;
  lastSpin: FortuneSpin | null;
  initiallyAvailable: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [rotation, setRotation] = useState(() =>
    lastSpin ? targetAngle(segmentIndexFor(lastSpin.outcome)) : 0,
  );
  const [result, setResult] = useState<FortuneSpin | null>(lastSpin);
  const [available, setAvailable] = useState(initiallyAvailable);
  const [animating, setAnimating] = useState(false);
  const [spinStartedAt, setSpinStartedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const pendingResult = useRef<FortuneResult | null>(null);
  const spinning = useRef(false);
  const tickTimer = useRef<number | null>(null);

  const stopSpinSound = useCallback(() => {
    spinning.current = false;
    if (tickTimer.current !== null) window.clearTimeout(tickTimer.current);
    tickTimer.current = null;
  }, []);

  /** Soft ratchet ticks that slow down with the wheel, governed by the master toggle. */
  function queueSpinTick(elapsed: number) {
    if (!spinning.current) return;
    const delay = 90 + Math.min(1, elapsed / 4600) * 210;
    tickTimer.current = window.setTimeout(() => {
      if (!spinning.current) return;
      playSound("spin");
      queueSpinTick(elapsed + delay);
    }, delay);
  }

  /** Starts the ratchet when the wheel begins moving, not when the click lands. */
  function startSpinSound() {
    if (spinning.current) return;
    spinning.current = true;
    queueSpinTick(0);
  }

  const settle = useCallback(
    (value: FortuneResult) => {
      if (!pendingResult.current) return;
      pendingResult.current = null;
      stopSpinSound();
      setResult(value);
      setAnimating(false);
      setSpinStartedAt(null);
      setAvailable(false);
      setCelebrating(true);
      if (value.delta !== 0) celebrateBirre({ amount: value.delta, reason: "wheel_fortune" });
    },
    [stopSpinSound],
  );

  useEffect(() => stopSpinSound, [stopSpinSound]);

  useEffect(() => {
    if (!celebrating) return;
    const timer = window.setTimeout(() => setCelebrating(false), 2800);
    return () => window.clearTimeout(timer);
  }, [celebrating]);

  // Safety net if transitionend never arrives. It starts with the visual spin,
  // not with the click, so a slow server answer cannot cut the animation short.
  useEffect(() => {
    if (spinStartedAt === null) return;
    const remaining = Math.max(0, 5400 - (Date.now() - spinStartedAt));
    const timer = window.setTimeout(() => {
      if (pendingResult.current) settle(pendingResult.current);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [spinStartedAt, settle]);

  useEffect(() => {
    const nextSpinAt = result?.nextSpinAt ?? null;
    if (!nextSpinAt) return;
    const end = new Date(nextSpinAt).getTime();
    if (!Number.isFinite(end)) return;

    let didRefresh = false;
    const update = () => {
      const left = Math.max(0, end - Date.now());
      setRemaining(left);
      setAvailable(left === 0);
      if (left === 0 && !didRefresh) {
        didRefresh = true;
        router.refresh();
      }
      return left > 0;
    };

    if (!update()) return;
    const timer = window.setInterval(() => {
      if (!update()) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result?.nextSpinAt, router]);

  function spin() {
    setError(null);
    // Keep unlocking inside the user gesture, but stay silent until the wheel
    // actually starts turning after the trusted result has arrived.
    resumeSoundContext();
    setAnimating(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    startTransition(async () => {
      const action = await spinFortuneWheel();
      if (action.status === "error") {
        stopSpinSound();
        setError(action.message);
        setAnimating(false);
        setSpinStartedAt(null);
        return;
      }
      if (action.status !== "saved") {
        stopSpinSound();
        setAnimating(false);
        setSpinStartedAt(null);
        return;
      }

      const value = action.result;
      if (reduced) {
        setRotation(targetAngle(value.segmentIndex));
        pendingResult.current = value;
        settle(value);
        return;
      }

      const currentMod = ((rotation % 360) + 360) % 360;
      const offset = (targetAngle(value.segmentIndex) - currentMod + 360) % 360;
      pendingResult.current = value;
      startSpinSound();
      setSpinStartedAt(Date.now());
      setRotation(rotation + 360 * FULL_TURNS + offset);
    });
  }

  // A narrow cream stop after each slice makes every outcome a clearly
  // separated wedge instead of a continuous colour band.
  const gap = 1.6;
  const gradient = `conic-gradient(${FORTUNE_SEGMENTS.map((segment, index) => {
    const start = index * SEGMENT_ANGLE;
    const end = (index + 1) * SEGMENT_ANGLE;
    const boundary = (end - gap).toFixed(1);
    return `${SEGMENT_COLORS[segment.tone]} ${start}deg ${boundary}deg, var(--surface) ${boundary}deg ${end}deg`;
  }).join(", ")})`;

  const tone = result
    ? (FORTUNE_SEGMENTS.find((segment) => segment.outcome === result.outcome)?.tone ?? "special")
    : null;
  const isDisabled = pending || animating || !available;
  const celebratingTone =
    celebrating && result
      ? FORTUNE_SEGMENTS.find((segment) => segment.outcome === result.outcome)?.tone
      : null;

  return (
    <div className="fortune-stage">
      <div className="fortune-balance" aria-live="polite">
        <span>IL TUO SALDO</span>
        <strong>{result && celebrating ? result.balanceAfter : balance} 🍺</strong>
      </div>

      <div className="fortune-wheel-wrap">
        <span className="wheel-pointer" aria-hidden="true" />
        <div
          className="fortune-wheel"
          style={{
            background: gradient,
            transform: `rotate(${rotation}deg)`,
            transition: animating
              ? "transform 4.6s cubic-bezier(.12,.68,.12,1)"
              : "none",
          }}
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget && pendingResult.current) {
              settle(pendingResult.current);
            }
          }}
          aria-hidden="true"
        >
          {FORTUNE_SEGMENTS.map((segment, index) => {
            const angle = index * SEGMENT_ANGLE + SEGMENT_ANGLE / 2;
            return (
              <span
                className="fortune-wheel-label"
                key={segment.outcome}
                style={
                  {
                    // Rotate the radial direction, move to the slice centre,
                    // counter-rotate the text, then centre the label on that
                    // point (its top-left corner starts at the wheel centre).
                    transform: `rotate(${angle}deg) translateY(calc(var(--fortune-wheel-size) * -0.36)) rotate(${-angle}deg) translate(-50%, -50%)`,
                  } as CSSProperties
                }
              >
                {segment.label}
              </span>
            );
          })}
          <span className="fortune-wheel-hub" aria-hidden="true" />
        </div>

        {celebratingTone && (celebratingTone === "gold" || celebratingTone === "special") ? (
          <div className={`fortune-celebration is-${celebratingTone}`} aria-hidden="true">
            {CONFETTI.map((piece, index) => (
              <span
                key={index}
                style={
                  {
                    "--fx": `${piece.x}px`,
                    "--fy": `${piece.y}px`,
                    animationDelay: piece.delay,
                  } as CSSProperties
                }
              >
                {celebratingTone === "special" && result?.outcome === "bankrupt" ? "💸" : "✦"}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <button
        className="button button-dark fortune-spin-button"
        type="button"
        onClick={spin}
        disabled={isDisabled}
      >
        {pending || animating ? "GIRO…" : "GIRA LA RUOTA"}
      </button>

      {result ? (
        <section className={`fortune-result panel${tone ? ` tone-${tone}` : ""}`} role="status">
          <span className="eyebrow">
            {result.delta > 0 ? "HAI VINTO" : result.delta < 0 ? "HAI PERSO" : "ESITO DEL GIRO"}
          </span>
          <strong>{fortuneMessage(result.outcome, result.delta)}</strong>
          <span className="fortune-result-delta">
            {result.delta === 0
              ? "Nessuna variazione"
              : `${result.delta > 0 ? "+" : ""}${result.delta} 🍺`}
          </span>
          <span className="fortune-result-balance">Saldo aggiornato: {result.balanceAfter} 🍺</span>
          {!available ? (
            <span className="fortune-result-cooldown">
              Prossimo giro tra <strong className="fortune-countdown">{formatCooldown(remaining ?? 0)}</strong>
            </span>
          ) : (
            <span className="fortune-result-cooldown">Il tuo giro di oggi è disponibile!</span>
          )}
        </section>
      ) : (
        <p className="fortune-hint">Il Fato decide, tu devi solo spinnare.</p>
      )}

      {error ? (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
