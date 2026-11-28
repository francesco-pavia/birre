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
import { playSound } from "@/lib/ui/sound-effects";

/** The shape already returned by the owner's RLS-scoped ledger query. */
export type RecentAward = {
  id: string;
  amount: number;
  reason: PointReason;
  createdAt: string;
};

type ActiveReward = { id: number; amount: number; reason: PointReason };

const LAST_SEEN_KEY = "birre-reward-last-seen";
const CATCH_UP_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_CATCH_UP_GROUPS = 3;
const CATCH_UP_GAP_MS = 320;
const CLEANUP_MS = 2400;

/** Positive awards the group can earn; refunds and manual changes are excluded. */
const CELEBRATED_REASONS = new Set<PointReason>([
  "daily_photo_correct",
  "daily_poll_vote",
  "daily_poll_bonus",
  "daily_custom_reward",
  "daily_meme_vote",
  "team_week_reward",
  "bet_payout",
  "wheel_prize",
  "impostor_prize",
  "secret_santa_prize",
  "event_checkin",
  "event_checkin_organizer",
]);

const PARTICLE_PATTERN = [
  { x: -54, y: -20 },
  { x: -28, y: -48 },
  { x: 4, y: -58 },
  { x: 36, y: -42 },
  { x: 58, y: -10 },
  { x: 18, y: -12 },
];

const SPARKLE_PATTERN = [
  { x: -78, y: -34, delay: "80ms" },
  { x: -42, y: -70, delay: "140ms" },
  { x: 14, y: -82, delay: "40ms" },
  { x: 70, y: -58, delay: "180ms" },
  { x: 82, y: -6, delay: "110ms" },
  { x: -10, y: -30, delay: "220ms" },
];

function patternFor(id: number) {
  const shift = (id % 5) * 9;
  return PARTICLE_PATTERN.map((point, index) => ({
    x: point.x + (index % 2 === 0 ? -shift : shift),
    y: point.y + (index % 3) * 6,
  }));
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
  const particles = useMemo(() => patternFor(reward.id), [reward.id]);

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const target = Array.from(document.querySelectorAll<HTMLElement>('[data-nav="ranking"]')).find(
      (element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      },
    );

    playSound("coin");

    // Reduced motion, no visible nav, or no Web Animations support: still show
    // the amount and reason briefly, but never move anything around.
    if (reduced || !target || typeof Element.prototype.animate !== "function") {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) onDone(reward.id);
        }, 1200),
      );
      return () => {
        cancelled = true;
        timers.forEach((timer) => window.clearTimeout(timer));
      };
    }

    const textRect = textRef.current?.getBoundingClientRect();
    const originX = textRect ? textRect.left + textRect.width / 2 : window.innerWidth / 2;
    const originY = textRect ? textRect.top + textRect.height / 2 : window.innerHeight * 0.46;
    const navRect = target.getBoundingClientRect();
    const flyX = navRect.left + navRect.width / 2 - originX;
    const flyY = navRect.top + navRect.height / 2 - originY;

    const animations: Animation[] = [];
    particleRefs.current.forEach((element, index) => {
      if (!element) return;
      const burst = particles[index];
      const controlX = (burst.x + flyX) / 2 + (index % 2 === 0 ? -22 : 22);
      const controlY = Math.min(burst.y, flyY) - 52;
      const keyframes: Keyframe[] = [
        { transform: "translate(-50%, -50%) scale(.45)", opacity: 0, offset: 0 },
        {
          transform: `translate(calc(-50% + ${burst.x}px), calc(-50% + ${burst.y}px)) scale(1.08)`,
          opacity: 1,
          offset: 0.18,
        },
        {
          transform: `translate(calc(-50% + ${burst.x * 0.82}px), calc(-50% + ${burst.y * 0.82 + 10}px)) scale(1)`,
          opacity: 1,
          offset: 0.3,
        },
      ];
      for (let step = 1; step <= 7; step += 1) {
        const t = step / 7;
        const x = quadratic(burst.x, controlX, flyX, t);
        const y = quadratic(burst.y, controlY, flyY, t);
        keyframes.push({
          transform: `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px)) scale(${(
            1 - t * 0.55
          ).toFixed(3)})`,
          opacity: 1 - t * 0.35,
          offset: 0.3 + 0.7 * t,
        });
      }
      animations.push(
        element.animate(keyframes, {
          duration: 1300,
          easing: "linear",
          fill: "forwards",
        }),
      );
    });

    let done = false;
    const finish = () => {
      if (done || cancelled) return;
      done = true;
      target.removeAttribute("data-reward-hit");
      onDone(reward.id);
    };

    timers.push(
      window.setTimeout(() => {
        playSound("coin");
        if (target.isConnected) target.setAttribute("data-reward-hit", "");
        timers.push(
          window.setTimeout(() => target.removeAttribute("data-reward-hit"), 480),
        );
      }, 1120),
    );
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
      target.removeAttribute("data-reward-hit");
    };
  }, [onDone, particles, reduced, reward.id]);

  return (
    <div className="reward-burst" data-reward-amount={reward.amount} data-reward-reason={reward.reason}>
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
 * Global, non-blocking celebration layer. Rewards are announced by the UI with
 * `celebrateBirre()`; unrelated bonuses earned while the app was closed are
 * replayed once on the first cold start after reconnect.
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
      if (!detail || !Number.isFinite(detail.amount) || detail.amount <= 0) return;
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
      const unseen: RecentAward[] = [];
      for (const award of awards) {
        if (award.id === lastSeen) break;
        if (
          Date.now() - new Date(award.createdAt).getTime() > CATCH_UP_WINDOW_MS ||
          !CELEBRATED_REASONS.has(award.reason)
        ) {
          continue;
        }
        unseen.push(award);
      }
      writeLastSeen(awards[0].id);
      if (unseen.length === 0) return;

      const grouped = new Map<PointReason, number>();
      for (const award of unseen) {
        grouped.set(award.reason, (grouped.get(award.reason) ?? 0) + award.amount);
      }
      let delay = 250;
      for (const [reason, amount] of Array.from(grouped).slice(0, MAX_CATCH_UP_GROUPS)) {
        catchUpTimers.current.push(
          window.setTimeout(() => celebrateBirre({ amount, reason }), delay),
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
