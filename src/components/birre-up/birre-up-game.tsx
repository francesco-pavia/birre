"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";

import { BIRRE_UP_CAMERA } from "@/lib/birre-up/config";
import {
  playBettaCapocchia,
  playBettaComplimenti,
  playBettaSveglia,
  playBirreUpFinish,
  playBirreUpSplash,
  playBirreUpZone,
  unlockBirreUpAudio,
} from "@/lib/birre-up/audio";
import {
  getSoundEnabledSnapshot,
  setSoundEnabled,
  subscribeSoundEnabled,
} from "@/lib/ui/sound-effects";
import { celebrateBirre } from "@/lib/ui/birre-reward";
import { submitBirreUpRun } from "@/lib/birre-up/actions";
import type { BirreUpSubmitResult } from "@/lib/birre-up/actions";
import { createBirreUpInput, type BirreUpSnapshot } from "@/lib/birre-up/types";
import { BirreUpHud, formatRunTime } from "./hud";
import { TouchControls } from "./touch-controls";

const GameCanvas = dynamic(() => import("./engine/game-canvas"), {
  ssr: false,
  loading: () => <div className="bu-loading">Carico il mondo…</div>,
});

type Phase = "playing" | "paused" | "results";
type ServerResult = Extract<BirreUpSubmitResult, { ok: true }>["result"];
type SavedRun = { snapshot: BirreUpSnapshot; server: ServerResult | null; error: string | null };

const INITIAL_SNAPSHOT: BirreUpSnapshot = {
  altitude: 0,
  maxAltitude: 0,
  elapsedMs: 0,
  salsicce: 0,
  falls: 0,
  zoneName: "GLATTBRONX",
  zoneProgress: 0,
  zoneComplete: false,
  portalReached: false,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function BirreUpGame({ onExit }: { onExit: () => void }) {
  const router = useRouter();
  const inputRef = useRef(createBirreUpInput());
  const snapshotRef = useRef(INITIAL_SNAPSHOT);
  const drag = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const ended = useRef(false);
  const [result, setResult] = useState<SavedRun | null>(null);
  const [saving, setSaving] = useState(false);

  const [phase, setPhase] = useState<Phase>("playing");
  const [snapshot, setSnapshot] = useState(INITIAL_SNAPSHOT);
  const [runId, setRunId] = useState(0);
  const [soundEnabled, setSoundEnabledState] = useState(getSoundEnabledSnapshot);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [zoneBanner, setZoneBanner] = useState<string | null>(null);
  const [splash, setSplash] = useState(false);
  const [heaven, setHeaven] = useState(false);
  // Start empty so the first snapshot (GLATTBRONX) plays the entry fade too.
  const lastZone = useRef("");
  const lastFalls = useRef(0);
  const clientRunIdRef = useRef("");
  const paradisoCues = useRef({ sveglia: false, capocchia: false });

  const quality = useMemo<"low" | "high">(() => {
    if (typeof window === "undefined") return "low";
    const nav = navigator as Navigator & { deviceMemory?: number };
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    return !coarse && (nav.hardwareConcurrency ?? 4) >= 8 && (nav.deviceMemory ?? 4) >= 8
      ? "high"
      : "low";
  }, []);

  useEffect(() => {
    if (!clientRunIdRef.current) clientRunIdRef.current = crypto.randomUUID();
    queueMicrotask(() => {
      try {
        const canvas = document.createElement("canvas");
        setSupported(Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl")));
      } catch {
        setSupported(false);
      }
    });
  }, []);

  useEffect(
    () => subscribeSoundEnabled(() => setSoundEnabledState(getSoundEnabledSnapshot())),
    [],
  );

  const togglePause = useCallback(() => {
    setPhase((current) =>
      current === "playing" ? "paused" : current === "paused" ? "playing" : current,
    );
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      unlockBirreUpAudio();
      const input = inputRef.current;
      switch (event.code) {
        case "KeyW":
        case "ArrowUp":
          input.moveY = 1;
          event.preventDefault();
          break;
        case "KeyS":
        case "ArrowDown":
          input.moveY = -1;
          event.preventDefault();
          break;
        case "KeyA":
        case "ArrowLeft":
          input.moveX = -1;
          event.preventDefault();
          break;
        case "KeyD":
        case "ArrowRight":
          input.moveX = 1;
          event.preventDefault();
          break;
        case "Space":
          if (!event.repeat) input.jumpQueued = true;
          event.preventDefault();
          break;
        case "ShiftLeft":
        case "ShiftRight":
          input.sprint = true;
          break;
        case "Escape":
          togglePause();
          break;
      }
    }

    function onKeyUp(event: KeyboardEvent) {
      const input = inputRef.current;
      if (["KeyW", "ArrowUp", "KeyS", "ArrowDown"].includes(event.code)) input.moveY = 0;
      if (["KeyA", "ArrowLeft", "KeyD", "ArrowRight"].includes(event.code)) input.moveX = 0;
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") input.sprint = false;
    }

    function onBlur() {
      Object.assign(inputRef.current, createBirreUpInput());
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [togglePause]);

  const onSnapshot = useCallback((next: BirreUpSnapshot) => {
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  useEffect(() => {
    if (snapshot.zoneName !== lastZone.current) {
      lastZone.current = snapshot.zoneName;
      setZoneBanner(snapshot.zoneName);
      playBirreUpZone();
    }
  }, [snapshot.zoneName]);

  useEffect(() => {
    if (!zoneBanner) return;
    const timer = window.setTimeout(() => setZoneBanner(null), 2400);
    return () => window.clearTimeout(timer);
  }, [zoneBanner]);

  useEffect(() => {
    if (snapshot.falls > lastFalls.current && snapshot.zoneName === "LETTEN") {
      setSplash(true);
      playBirreUpSplash();
    }
    lastFalls.current = snapshot.falls;
  }, [snapshot.falls, snapshot.zoneName]);

  useEffect(() => {
    if (!splash) return;
    const timer = window.setTimeout(() => setSplash(false), 950);
    return () => window.clearTimeout(timer);
  }, [splash]);

  useEffect(() => {
    if (snapshot.zoneName !== "PARADISO") {
      paradisoCues.current = { sveglia: false, capocchia: false };
      return;
    }
    if (!paradisoCues.current.sveglia && snapshot.zoneProgress >= 1) {
      paradisoCues.current.sveglia = true;
      playBettaSveglia();
    }
    if (!paradisoCues.current.capocchia && snapshot.zoneProgress >= 50) {
      paradisoCues.current.capocchia = true;
      playBettaCapocchia();
    }
  }, [snapshot.zoneName, snapshot.zoneProgress]);

  useEffect(() => {
    if (snapshot.portalReached) void endRun(true);
  }, [snapshot.portalReached]);

  async function endRun(completed = false) {
    if (ended.current) return;
    ended.current = true;
    const snapshot = snapshotRef.current;
    setSaving(true);
    const response = await submitBirreUpRun({
      clientRunId: clientRunIdRef.current,
      maxAltitude: snapshot.maxAltitude,
      durationMs: snapshot.elapsedMs,
      salsicce: snapshot.salsicce,
      falls: snapshot.falls,
    });
    if (response.ok && response.result.birreAwarded > 0) {
      celebrateBirre({
        amount: response.result.birreAwarded,
        reason:
          response.result.zonesCompleted > 0 ? "birre_up_zone" : "birre_up_record",
      });
    }
    setResult({
      snapshot,
      server: response.ok ? response.result : null,
      error: response.ok ? null : response.error,
    });
    setSaving(false);
    setHeaven(completed);
    if (completed) playBettaComplimenti();
    else playBirreUpFinish();
    setPhase("results");
  }

  function restart() {
    ended.current = false;
    setResult(null);
    setZoneBanner(null);
    setSplash(false);
    setHeaven(false);
    lastZone.current = "";
    lastFalls.current = 0;
    paradisoCues.current = { sveglia: false, capocchia: false };
    clientRunIdRef.current = crypto.randomUUID();
    Object.assign(inputRef.current, createBirreUpInput());
    setSnapshot(INITIAL_SNAPSHOT);
    snapshotRef.current = INITIAL_SNAPSHOT;
    setRunId((current) => current + 1);
    setPhase("playing");
  }

  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button, .bu-touch")) return;
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.pointer !== event.pointerId) return;
    const input = inputRef.current;
    input.orbitYaw -= (event.clientX - drag.current.x) * 0.006;
    input.orbitPitch = clamp(
      input.orbitPitch + (event.clientY - drag.current.y) * 0.005,
      BIRRE_UP_CAMERA.minPitch,
      BIRRE_UP_CAMERA.maxPitch,
    );
    drag.current.x = event.clientX;
    drag.current.y = event.clientY;
  }

  function stopDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  }

  function onWheel(event: ReactWheelEvent<HTMLDivElement>) {
    inputRef.current.zoomDelta += Math.sign(event.deltaY) * 0.7;
  }

  return (
    <div
      className="bu-overlay"
      onPointerDownCapture={unlockBirreUpAudio}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
      onWheel={onWheel}
    >
      {supported === null ? (
        <div className="bu-loading">Preparo la scena…</div>
      ) : supported ? (
        <GameCanvas
          key={runId}
          inputRef={inputRef}
          paused={phase !== "playing"}
          onSnapshot={onSnapshot}
          quality={quality}
        />
      ) : (
        <div className="bu-fallback" role="alert">
          <h2>Questo dispositivo non supporta la grafica 3D</h2>
          <p>Prova con un browser aggiornato o riattiva l’accelerazione hardware.</p>
          <button type="button" className="button" onClick={onExit}>Torna alle partite</button>
        </div>
      )}

      {supported && phase === "playing" ? (
        <>
          <BirreUpHud
            snapshot={snapshot}
            soundEnabled={soundEnabled}
            onPause={togglePause}
            onToggleSound={() => setSoundEnabled(!soundEnabled)}
          />
          <TouchControls inputRef={inputRef} />
          <p className="bu-desktop-hint">WASD per muoverti · Spazio per saltare · Shift per correre · trascina per orbitare</p>
        </>
      ) : null}

      {splash && phase === "playing" ? (
        <div className="bu-splash" role="status">
          <span aria-hidden="true">💦</span>
          <strong>SPLASH!</strong>
          <small>Ritorno all’ultimo checkpoint</small>
        </div>
      ) : null}

      {zoneBanner && phase === "playing" ? (
        <div className="bu-zone-transition" key={zoneBanner} role="status" aria-live="polite">
          <span className="eyebrow">NUOVA ZONA</span>
          <strong>{zoneBanner}</strong>
        </div>
      ) : null}

      {phase === "paused" ? (
        <div className="bu-modal-backdrop">
          <div className="bu-modal" role="dialog" aria-modal="true" aria-labelledby="bu-pause-title">
            <p className="eyebrow">IN PAUSA</p>
            <h2 id="bu-pause-title">Birre Up!</h2>
            <p className="bu-modal-copy">La corsa è ferma. Riprendi quando vuoi.</p>
            <dl className="bu-modal-stats">
              <div><dt>Quota massima</dt><dd>{Math.round(snapshot.maxAltitude)} m</dd></div>
              <div><dt>Tempo</dt><dd>{formatRunTime(snapshot.elapsedMs)}</dd></div>
              <div><dt>Salsicce</dt><dd>🌭 {snapshot.salsicce}</dd></div>
            </dl>
            <div className="bu-modal-actions">
              <button type="button" className="button" onClick={togglePause}>Riprendi</button>
              <button type="button" className="button outline" onClick={restart}>Ricomincia</button>
              <button type="button" className="button outline" onClick={() => endRun()} disabled={saving}>
                {saving ? "Salvataggio…" : "Termina corsa"}
              </button>
              <button type="button" className="button quiet" onClick={onExit}>Esci</button>
            </div>
          </div>
        </div>
      ) : null}

      {phase === "results" && result ? (
        <div className="bu-modal-backdrop">
          <div className="bu-modal bu-results" role="dialog" aria-modal="true" aria-labelledby="bu-results-title">
            <p className="eyebrow">FINE DELLA CORSA</p>
            <h2 id="bu-results-title">
              {heaven ? "Hai raggiunto il Paradiso!" : `Hai scalato fino a ${Math.round(result.snapshot.maxAltitude)} m`}
            </h2>
            {heaven ? (
              <div className="bu-heaven" role="status">
                <Image
                  src="/birre-up-paradiso.jpg"
                  alt="Betta vestita da angelo con aureola e ali"
                  width={280}
                  height={320}
                  className="bu-heaven-image"
                />
                <strong>Benvenuta al Talacher 43!</strong>
                <p>Il portale si è aperto. Che botta di fortuna! 🍺</p>
              </div>
            ) : null}
            {result.server ? (
              <>
                {result.server.personalRecord ? (
                  <p className="bu-record-badge" role="status">🏆 Nuovo record personale</p>
                ) : (
                  <p className="bu-modal-copy">Record personale non aggiornato.</p>
                )}
                <dl className="bu-modal-stats">
                  <div><dt>Quota massima</dt><dd>{Math.round(result.server.maxAltitude)} m</dd></div>
                  <div><dt>Tempo di gioco</dt><dd>{formatRunTime(result.server.durationMs)}</dd></div>
                  <div><dt>Zone scalate</dt><dd>{result.server.zonesCompleted}/5</dd></div>
                  <div><dt>Salsicce raccolte</dt><dd>🌭 {result.server.salsicce}</dd></div>
                  <div><dt>Ricadute</dt><dd>{result.server.falls}</dd></div>
                  <div><dt>Birre guadagnate</dt><dd>{result.server.birreAwarded} 🍺</dd></div>
                </dl>
                <p className="bu-modal-note">
                  Risultato e record salvati nel tuo account. Il premio rispetta i limiti giornalieri.
                </p>
              </>
            ) : (
              <>
                <dl className="bu-modal-stats">
                  <div><dt>Quota massima</dt><dd>{Math.round(result.snapshot.maxAltitude)} m</dd></div>
                  <div><dt>Tempo di gioco</dt><dd>{formatRunTime(result.snapshot.elapsedMs)}</dd></div>
                  <div><dt>Salsicce raccolte</dt><dd>🌭 {result.snapshot.salsicce}</dd></div>
                  <div><dt>Ricadute</dt><dd>{result.snapshot.falls}</dd></div>
                </dl>
                <p className="bu-modal-error" role="alert">
                  {result.error} Il risultato non è stato salvato; riprova con una nuova corsa.
                </p>
              </>
            )}
            <div className="bu-modal-actions">
              <button type="button" className="button" onClick={restart}>Gioca ancora</button>
              <button type="button" className="button outline" onClick={() => router.push("/play/partite")}>Torna alle partite</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
