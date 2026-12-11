"use client";

import { useEffect, useRef } from "react";

import { diceRotation } from "@/lib/birropoly/config";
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

const FACES = [
  { value: 1, className: "front" },
  { value: 6, className: "back" },
  { value: 3, className: "right" },
  { value: 4, className: "left" },
  { value: 2, className: "top" },
  { value: 5, className: "bottom" },
] as const;

function Face({ value, className }: { value: number; className: string }) {
  return (
    <span className={`birro-dice-face ${className}`} aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={PIPS[value]?.includes(index + 1) ? "pip" : "pip empty"} />
      ))}
    </span>
  );
}

function Die({ value }: { value: number }) {
  const rotation = diceRotation(value);
  return (
    <span
      className="birro-dice-cube"
      style={{
        ["--rx" as string]: `${rotation.x + 720}deg`,
        ["--ry" as string]: `${rotation.y + 720}deg`,
      }}
    >
      {FACES.map((face) => (
        <Face key={face.className} value={face.value} className={face.className} />
      ))}
    </span>
  );
}

export function BirropolyDice({ state }: { state: BirropolyState }) {
  const roll = state.lastRoll;
  const signature = roll ? `${roll.userId}-${roll.die1}-${roll.die2}-${roll.inJail}` : "none";
  const previous = useRef(signature);

  // The confirmed roll arrives with the server state. The keyed cubes remount
  // to start the 3D tumble; the sound starts in the same commit so they stay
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
        <span role="img" aria-label={roll ? `Dadi: ${roll.die1} e ${roll.die2}` : "Dadi in attesa"}>
          <Die value={roll?.die1 ?? 1} />
          <Die value={roll?.die2 ?? 1} />
        </span>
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
