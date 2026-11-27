"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { drawWheel, type WheelActionState } from "@/lib/games/actions";
import { playSound } from "@/lib/ui/sound-effects";

const INITIAL: WheelActionState = { status: "idle" };

const COLORS = [
  "#b97a12", "#a83e2c", "#3f6b46", "#6b5b95",
  "#b5651d", "#4f7f8a", "#8a5a18", "#7a4b53",
];

export function WheelStage({
  gameId,
  participants,
  winnerId,
  isCreator,
  active,
  prize,
}: {
  gameId: string;
  participants: { id: string; displayName: string }[];
  winnerId: string | null;
  isCreator: boolean;
  active: boolean;
  prize: number;
}) {
  const [winner, setWinner] = useState<string | null>(winnerId);
  const [animating, setAnimating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const celebrateRef = useRef(false);

  useEffect(() => {
    if (!celebrateRef.current || animating || !winner) return;
    celebrateRef.current = false;
    playSound("achievement");
  }, [animating, winner]);

  const count = participants.length;
  const winnerIndex = winner ? participants.findIndex((person) => person.id === winner) : -1;
  const segment = count > 0 ? 360 / count : 0;
  const rotation =
    winnerIndex >= 0 ? 360 * 5 + ((360 - (winnerIndex * segment + segment / 2)) % 360) : 0;

  const winnerName = winnerIndex >= 0 ? participants[winnerIndex].displayName : null;
  const gradient =
    count > 0
      ? `conic-gradient(${participants
          .map(
            (_, index) =>
              `${COLORS[index % COLORS.length]} ${(index * 360) / count}deg ${
                ((index + 1) * 360) / count
              }deg`,
          )
          .join(", ")})`
      : "var(--surface-sunk)";

  function spin() {
    setError(null);
    celebrateRef.current = true;
    setAnimating(true);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("game_id", gameId);
      const result = await drawWheel(INITIAL, formData);
      if (result.status === "error") {
        setError(result.message ?? "Non siamo riusciti a girare la ruota.");
        celebrateRef.current = false;
        setAnimating(false);
        playSound("error");
        return;
      }
      if (result.winnerId) setWinner(result.winnerId);
    });
  }

  return (
    <div className="wheel-stage">
      <div className="wheel-wrap">
        <span className="wheel-pointer" aria-hidden="true" />
        <div
          className="wheel"
          style={{
            background: gradient,
            transform: `rotate(${rotation}deg)`,
            transition: animating ? "transform 4.2s cubic-bezier(.12,.68,.12,1)" : "none",
          }}
          onTransitionEnd={() => setAnimating(false)}
          aria-hidden="true"
        >
          {participants.map((person, index) => {
            const angle = (index * 360) / count + segment / 2;
            return (
              <span
                className="wheel-name"
                key={person.id}
                style={{ transform: `rotate(${angle}deg) translateY(-110px) rotate(${-angle}deg)` }}
              >
                {person.displayName}
              </span>
            );
          })}
        </div>
      </div>

      {winnerName && !animating ? (
        <div className="wheel-result" role="status">
          <span aria-hidden="true">✦</span>
          <strong>{winnerName}</strong>
          <span>ha vinto {prize} 🍺 nuove</span>
        </div>
      ) : null}

      {active && isCreator && !winner ? (
        <button className="button button-dark" type="button" onClick={spin} disabled={pending || animating}>
          {pending ? "Giro…" : "Gira la ruota"}
        </button>
      ) : null}

      {error ? (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
