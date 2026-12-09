"use client";

import type { BirropolyState } from "@/lib/birropoly/types";

const PIPS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

function Die({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <span className={`birro-die ${rolling ? "rolling" : ""}`} aria-label={rolling ? "Dado in rotazione" : `Dado: ${value}`}>
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={PIPS[value]?.includes(index + 1) ? "pip" : "pip empty"} />
      ))}
    </span>
  );
}

export function BirropolyDice({ state }: { state: BirropolyState }) {
  const roll = state.lastRoll;
  const signature = roll ? `${roll.userId}-${roll.die1}-${roll.die2}-${roll.inJail}` : "none";

  return (
    <section className="birro-dice-panel" aria-label="Dadi">
      <p className="eyebrow">DADI</p>
      <div className="birro-dice-stage" key={signature}>
        <Die value={roll?.die1 ?? 1} rolling={Boolean(roll)} />
        <Die value={roll?.die2 ?? 1} rolling={Boolean(roll)} />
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
