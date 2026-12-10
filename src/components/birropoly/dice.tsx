"use client";

import { useEffect, useRef } from "react";

import type { BirropolyState } from "@/lib/birropoly/types";
import { playSoundWhenReady } from "@/lib/ui/sound-effects";

const PIPS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

function Die({ value }: { value: number }) {
  return (
    <span className="birro-die rolling" aria-label={`Dado: ${value}`}>
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={PIPS[value]?.includes(index + 1) ? "pip" : "pip empty"} />
      ))}
    </span>
  );
}

export function BirropolyDice({ state }: { state: BirropolyState }) {
  const roll = state.lastRoll;
  const signature = roll ? `${roll.userId}-${roll.die1}-${roll.die2}-${roll.inJail}` : "none";
  const previous = useRef(signature);

  // The confirmed roll arrives with the server state. The keyed dice remount
  // starts the visual shake; the sound starts in the same commit so they stay
  // together, like the Ruota della Fortuna ratchet.
  useEffect(() => {
    if (previous.current === signature) return;
    previous.current = signature;
    playSoundWhenReady("dice");
  }, [signature]);

  return (
    <section className="birro-dice-panel" aria-label="Dadi">
      <p className="eyebrow">DADI</p>
      <div className="birro-dice-stage" key={signature}>
        <Die value={roll?.die1 ?? 1} />
        <Die value={roll?.die2 ?? 1} />
      </div>
      <p className="birro-dice-caption">
        {roll
          ? `${roll.die1} + ${roll.die2} = ${roll.die1 + roll.die2}${roll.doubles ? " · doppio!" : ""}`
          : "I dadi saranno generati dal server"}
      </p>
      {roll?.inJail ? <p className="birro-note">Tiro dal Centro di Disintossicazione</p> : null}
    </section>
  );
}
