"use client";

import type { PointerEvent, RefObject } from "react";
import { useRef } from "react";

import type { BirreUpInput } from "@/lib/birre-up/types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Touch joystick and action buttons. DOM styles are updated directly to avoid per-frame React renders. */
export function TouchControls({ inputRef }: { inputRef: RefObject<BirreUpInput> }) {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const activePointer = useRef<number | null>(null);

  function move(event: PointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId || !pad.current) return;
    const rect = pad.current.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const radius = rect.width / 2;
    const x = clamp(dx / radius, -1, 1);
    const y = clamp(dy / radius, -1, 1);
    inputRef.current.moveX = x;
    inputRef.current.moveY = -y;
    if (knob.current) knob.current.style.transform = `translate(${x * radius * 0.55}px, ${y * radius * 0.55}px)`;
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
    if (knob.current) knob.current.style.transform = "translate(0, 0)";
  }

  return (
    <div className="bu-touch bu-touch-controls" aria-label="Controlli touch">
      <div
        className="bu-joystick"
        ref={pad}
        onPointerDown={(event) => {
          event.stopPropagation();
          activePointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          move(event);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        role="group"
        aria-label="Leva di movimento"
      >
        <span className="bu-joystick-knob" ref={knob} />
      </div>
      <div className="bu-touch-buttons">
        <button
          type="button"
          className="bu-touch-button bu-sprint"
          aria-label="Corri"
          onPointerDown={(event) => {
            event.stopPropagation();
            inputRef.current.sprint = true;
          }}
          onPointerUp={() => { inputRef.current.sprint = false; }}
          onPointerCancel={() => { inputRef.current.sprint = false; }}
          onPointerLeave={() => { inputRef.current.sprint = false; }}
        >
          ⏩
        </button>
        <button
          type="button"
          className="bu-touch-button bu-jump"
          aria-label="Salta"
          onPointerDown={(event) => {
            event.stopPropagation();
            inputRef.current.jumpQueued = true;
          }}
        >
          ↑
        </button>
      </div>
    </div>
  );
}
