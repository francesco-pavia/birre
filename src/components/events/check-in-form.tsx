"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

import { checkInToEvent, type CheckInState } from "@/lib/events/actions";
import { celebrateBirre } from "@/lib/ui/birre-reward";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: CheckInState = { status: "idle" };

/** A scan gives us the check-in URL; manual input gives us the short code. */
function extractCode(value: string): string {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    const code = url.searchParams.get("code");
    if (code) return code;
  } catch {
    // Not a URL: use the value as typed.
  }
  return trimmed;
}

export function CheckInForm({
  eventId,
  initialCode,
  alreadyCheckedIn,
}: {
  eventId: string;
  initialCode: string;
  alreadyCheckedIn: boolean;
}) {
  const [state, action, pending] = useActionState(checkInToEvent, INITIAL);
  useActionSound(state);
  const rewarded = useRef<CheckInState | null>(null);
  useEffect(() => {
    if (rewarded.current === state) return;
    rewarded.current = state;
    const reward = state.reward ?? 0;
    if (state.status === "success" && reward > 0) {
      celebrateBirre({ amount: reward, reason: "event_checkin" });
    }
  }, [state]);
  const [code, setCode] = useState(initialCode);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!scanning) return;

    let cancelled = false;
    let frame: number | null = null;

    function stop() {
      cancelled = true;
      if (frame !== null) cancelAnimationFrame(frame);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas) return;

        video.srcObject = stream;
        await video.play();

        const tick = () => {
          if (cancelled) return;
          if (video.readyState >= 2) {
            const context = canvas.getContext("2d", { willReadFrequently: true });
            if (context) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              context.drawImage(video, 0, 0, canvas.width, canvas.height);
              const image = context.getImageData(0, 0, canvas.width, canvas.height);
              const found = jsQR(image.data, image.width, image.height);
              if (found) {
                setCode(extractCode(found.data));
                setCameraError(null);
                setScanning(false);
                return;
              }
            }
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCameraError("Fotocamera non disponibile: inserisci il codice a mano.");
          setScanning(false);
        }
      }
    })();

    return stop;
  }, [scanning]);

  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="eventId" value={eventId} />
      {alreadyCheckedIn ? (
        <p className="auth-note" role="status">
          Hai già fatto il check-in a questo evento.
        </p>
      ) : null}
      <label className="field">
        <span>Codice check-in</span>
        <input
          name="code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          maxLength={64}
          placeholder="Scansiona il QR o scrivi il codice"
          required
        />
      </label>
      <button
        className="button button-outline"
        type="button"
        onClick={() => {
          setCameraError(null);
          setScanning((current) => !current);
        }}
      >
        {scanning ? "Ferma fotocamera" : "Scansiona il QR"}
      </button>
      {scanning ? (
        <div className="checkin-scanner">
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label="Fotocamera per scansionare il QR"
          />
          <canvas ref={canvasRef} hidden />
        </div>
      ) : null}
      {cameraError ? (
        <p className="auth-alert" role="alert">
          {cameraError}
        </p>
      ) : null}
      <button
        className="button button-dark"
        type="submit"
        disabled={pending || !code.trim()}
      >
        {pending ? "Verifico…" : "Conferma check-in"}
      </button>
      {state.status !== "idle" && state.message ? (
        <p
          className={state.status === "error" ? "auth-alert" : "auth-note"}
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
