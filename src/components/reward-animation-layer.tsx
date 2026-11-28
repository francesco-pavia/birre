"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { POINT_REASON_LABELS, formatSignedBirre } from "@/lib/scoring/format";
import type { PointReason } from "@/lib/supabase/database.types";
import {
  APP_READY_EVENT,
  BIRRE_REWARD_EVENT,
  celebrateBirre,
  type BirreReward,
} from "@/lib/ui/birre-reward";
import { playSoundWhenReady } from "@/lib/ui/sound-effects";

/** The shape already returned by the owner's RLS-scoped ledger query. */
export type RecentAward = {
  id: string;
  amount: number;
  reason: PointReason;
  createdAt: string;
};

type ActiveReward = { id: number; amount: number; reason: PointReason };

const LAST_SEEN_KEY = "birre-reward-last-seen";
const LAST_SHOWN_KEY = "birre-reward-last-shown";
/** Small allowance for clock skew between the device and the database. */
const CLOCK_TOLERANCE_MS = 15_000;
const CATCH_UP_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_CATCH_UP_GROUPS = 3;
const CATCH_UP_GAP_MS = 450;
const FLIGHT_MS = 4000;
const ARRIVAL_MS = 3400;
const GLOW_MS = 800;
const CLEANUP_MS = 5400;

const SPARKLE_PATTERN = [
  { x: -78, y: -34, delay: "100ms" },
  { x: -42, y: -70, delay: "180ms" },
  { x: 14, y: -82, delay: "60ms" },
  { x: 70, y: -58, delay: "240ms" },
  { x: 82, y: -6, delay: "140ms" },
  { x: -10, y: -30, delay: "300ms" },
];

/** Burst size follows the magnitude of the movement, using its absolute value. */
export function birreParticleCount(amount: number): number {
  const magnitude = Math.abs(amount);
  if (magnitude <= 25) return 6;
  if (magnitude <= 50) return 8;
  if (magnitude <= 100) return 10;
  if (magnitude <= 200) return 12;
  return 14;
}

/** Evenly spaced arc above the text with deterministic per-reward jitter. */
function patternFor(count: number, id: number) {
  return Array.from({ length: count }, (_, index) => {
    const angle = Math.PI * (1 + (index + 0.5) / count);
    const radius = 52 + ((index * 7 + id * 3) % 5) * 6;
    return {
      x: Math.round(Math.cos(angle) * radius) + ((id * 7 + index * 11) % 9) - 4,
      y: Math.round(Math.sin(angle) * radius * 0.72) + ((id + index) % 3) * 4,
    };
  });
}

function quadratic(from: number, control: number, to: number, t: number): number {
  const inverse = 1 - t;
  return inverse * inverse * from + 2 * inverse * t * control + t * t * to;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readLastSeen(): string | null {
  try {
    return window.localStorage.getItem(LAST_SEEN_KEY);
  } catch {
    return null;
  }
}

function writeLastSeen(id: string): void {
  try {
    window.localStorage.setItem(LAST_SEEN_KEY, id);
  } catch {
    // Storage can be blocked; catch-up simply replays on the next cold start.
  }
}

function readLastShown(): number | null {
  try {
    const stored = window.localStorage.getItem(LAST_SHOWN_KEY);
    if (stored === null) return null;
    const value = Number(stored);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** Marks a movement as already celebrated live, so catch-up cannot replay it. */
function writeLastShown(): void {
  try {
    window.localStorage.setItem(LAST_SHOWN_KEY, String(Date.now()));
  } catch {
    // Without storage, catch-up may replay once; the animation is still correct.
  }
}

function RewardBurst({
  reward,
  onDone,
}: {
  reward: ActiveReward;
  onDone: (id: number) => void;
}) {
  const [reduced] = useState(prefersReducedMotion);
  const textRef = useRef<HTMLDivElement>(null);
  const particleRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const particleCount = birreParticleCount(reward.amount);
  const particles = useMemo(() => patternFor(particleCount, reward.id), [particleCount, reward.id]);
  const isLoss = reward.amount < 0;

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const target = isLoss
      ? null
      : Array.from(document.querySelectorAll<HTMLElement>('[data-nav="ranking"]')).find(
          (element) => {
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          },
        );

    // The appear sound is started by the reward event listener, with the text.

    // Reduced motion, no visible nav for a gain, or no Web Animations support:
    // still show the signed amount and reason, but never move anything around.
    if (reduced || (!isLoss && !target) || typeof Element.prototype.animate !== "function") {
      timers.push(
        window.setTimeout(
          () => {
            if (!cancelled) onDone(reward.id);
          },
          reduced ? 3000 : 2000,
        ),
      );
      return () => {
        cancelled = true;
        timers.forEach((timer) => window.clearTimeout(timer));
      };
    }

    const textRect = textRef.current?.getBoundingClientRect();
    const originX = textRect ? textRect.left + textRect.width / 2 : window.innerWidth / 2;
    const originY = textRect ? textRect.top + textRect.height / 2 : window.innerHeight * 0.46;
    const navRect = target?.getBoundingClientRect();
    const flyX = navRect ? navRect.left + navRect.width / 2 - originX : 0;
    const flyY = navRect ? navRect.top + navRect.height / 2 - originY : 0;

    const animations: Animation[] = [];
    particleRefs.current.forEach((element, index) => {
      if (!element) return;
      const burst = particles[index];
      const controlX = isLoss
        ? burst.x + (index % 2 === 0 ? -26 : 26)
        : (burst.x + flyX) / 2 + (index % 2 === 0 ? -22 : 22);
      const controlY = isLoss ? burst.y + 40 : Math.min(burst.y, flyY) - 52;
      const endX = isLoss ? burst.x * 0.6 : flyX;
      const endY = isLoss ? burst.y + 240 : flyY;
      const keyframes: Keyframe[] = [
        { transform: "translate(-50%, -50%) scale(.45)", opacity: 0, offset: 0 },
        {
          transform: `translate(calc(-50% + ${burst.x}px), calc(-50% + ${burst.y}px)) scale(1.08)`,
          opacity: 1,
          offset: 0.12,
        },
        {
          transform: `translate(calc(-50% + ${burst.x * 0.82}px), calc(-50% + ${burst.y * 0.82 + 10}px)) scale(1)`,
          opacity: 1,
          offset: 0.22,
        },
      ];
      for (let step = 1; step <= 7; step += 1) {
        const t = step / 7;
        const x = quadratic(burst.x, controlX, endX, t);
        const y = quadratic(burst.y, controlY, endY, t);
        keyframes.push({
          transform: `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px)) scale(${(
            1 - t * 0.55
          ).toFixed(3)})`,
          opacity: isLoss ? 1 - t : 1 - t * 0.35,
          offset: 0.22 + 0.78 * t,
        });
      }
      animations.push(
        element.animate(keyframes, {
          duration: FLIGHT_MS,
          easing: "linear",
          fill: "forwards",
        }),
      );
    });

    let done = false;
    const finish = () => {
      if (done || cancelled) return;
      done = true;
      if (target) target.removeAttribute("data-reward-hit");
      onDone(reward.id);
    };

    if (!isLoss && target) {
      timers.push(
        window.setTimeout(() => {
          if (target.isConnected) target.setAttribute("data-reward-hit", "");
          timers.push(
            window.setTimeout(() => target.removeAttribute("data-reward-hit"), GLOW_MS),
          );
        }, ARRIVAL_MS),
      );
    }
    void Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))).then(
      finish,
    );
    timers.push(window.setTimeout(finish, CLEANUP_MS));

    return () => {
      cancelled = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      animations.forEach((animation) => {
        try {
          animation.cancel();
        } catch {
          // Already finished.
        }
      });
      if (target) target.removeAttribute("data-reward-hit");
    };
  }, [isLoss, onDone, particles, reduced, reward.id]);

  return (
    <div
      className={`reward-burst${isLoss ? " is-loss" : ""}`}
      data-reward-amount={reward.amount}
      data-reward-reason={reward.reason}
    >
      <div className="reward-text" ref={textRef}>
        <strong>{formatSignedBirre(reward.amount)}</strong>
        <span>{POINT_REASON_LABELS[reward.reason]}</span>
      </div>
      {reduced ? null : (
        <>
          {particles.map((_, index) => (
            <span
              className="reward-beer"
              key={index}
              ref={(element) => {
                particleRefs.current[index] = element;
              }}
              aria-hidden="true"
            >
              🍺
            </span>
          ))}
          {SPARKLE_PATTERN.map((sparkle, index) => (
            <span
              className="reward-sparkle"
              key={index}
              style={
                {
                  "--sx": `${sparkle.x}px`,
                  "--sy": `${sparkle.y}px`,
                  animationDelay: sparkle.delay,
                } as CSSProperties
              }
              aria-hidden="true"
            >
              ✦
            </span>
          ))}
        </>
      )}
    </div>
  );
}

/**
 * Global, non-blocking celebration layer. Rewards and losses are announced by
 * the UI with `celebrateBirre()`; movements that happened while the app was
 * closed are replayed once on the first cold start after reconnect.
 */
export function RewardAnimationLayer({ recentAwards }: { recentAwards: RecentAward[] }) {
  const [active, setActive] = useState<ActiveReward[]>([]);
  const nextId = useRef(0);
  const awardsRef = useRef(recentAwards);
  const catchUpDone = useRef(false);
  const catchUpTimers = useRef<number[]>([]);

  const remove = useCallback((id: number) => {
    setActive((current) => current.filter((reward) => reward.id !== id));
  }, []);

  useEffect(() => {
    const timers = catchUpTimers.current;
    const onReward = (event: Event) => {
      const detail = (event as CustomEvent<BirreReward>).detail;
      if (!detail || !Number.isFinite(detail.amount) || detail.amount === 0) return;
      // A movement shown live is already accounted for; do not replay it on
      // the next cold start.
      writeLastShown();
      // Same tick as the message: the event listener runs synchronously before
      // React commits the new burst.
      playSoundWhenReady(detail.amount < 0 ? "loss" : "coin");
      nextId.current += 1;
      const reward: ActiveReward = {
        id: nextId.current,
        amount: detail.amount,
        reason: detail.reason,
      };
      setActive((current) => [...current.slice(-2), reward]);
    };

    window.addEventListener(BIRRE_REWARD_EVENT, onReward);
    return () => {
      window.removeEventListener(BIRRE_REWARD_EVENT, onReward);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    const onAppReady = () => {
      if (catchUpDone.current) return;
      catchUpDone.current = true;

      const awards = awardsRef.current;
      if (awards.length === 0) return;
      const lastSeen = readLastSeen();
      const lastShown = readLastShown();
      const shownCutoff = lastShown === null ? -Infinity : lastShown + CLOCK_TOLERANCE_MS;
      const unseen: RecentAward[] = [];
      for (const award of awards) {
        if (award.id === lastSeen) break;
        const created = new Date(award.createdAt).getTime();
        if (!Number.isFinite(created)) continue;
        if (Date.now() - created > CATCH_UP_WINDOW_MS) continue;
        if (created <= shownCutoff) continue;
        unseen.push(award);
      }
      writeLastSeen(awards[0].id);
      if (unseen.length === 0) return;

      // Keep gains and losses separate: a stake and its refund must not cancel.
      const grouped = new Map<string, { reason: PointReason; amount: number }>();
      for (const award of unseen) {
        const key = `${award.reason}|${award.amount > 0 ? "gain" : "loss"}`;
        const entry = grouped.get(key) ?? { reason: award.reason, amount: 0 };
        entry.amount += award.amount;
        grouped.set(key, entry);
      }
      let delay = 250;
      for (const entry of Array.from(grouped.values()).slice(0, MAX_CATCH_UP_GROUPS)) {
        if (entry.amount === 0) continue;
        catchUpTimers.current.push(
          window.setTimeout(() => celebrateBirre(entry), delay),
        );
        delay += CATCH_UP_GAP_MS;
      }
    };

    window.addEventListener(APP_READY_EVENT, onAppReady);
    return () => window.removeEventListener(APP_READY_EVENT, onAppReady);
  }, []);

  return (
    <div className="reward-layer" data-reward-layer aria-hidden="true">
      {active.map((reward) => (
        <RewardBurst key={reward.id} reward={reward} onDone={remove} />
      ))}
    </div>
  );
}
