"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BirrevisionActionForm } from "@/components/birrevision/action-form";
import { BirrevisionBackLink } from "@/components/birrevision/back-link";
import { ConfirmAction } from "@/components/confirm-action";
import {
  advanceBirrevision,
  birrevisionHeartbeat,
  cancelBirrevision,
  leaveBirrevisionGame,
  submitBirrevisionAnswer,
  syncBirrevision,
} from "@/lib/birrevision/actions";
import { syncServerClock, serverNow, type ClockSync } from "@/lib/birrevision/audio/clock";
import {
  birrevisionDiagnostics,
  diagnosticsEnabled,
} from "@/lib/birrevision/audio/diagnostics";
import {
  isAudioContextRunning,
  loadClip,
  resumeAudioContext,
  schedulePlayback,
  type PlaybackController,
} from "@/lib/birrevision/audio/player";
import { BIRREVISION_INITIAL_STATE, type BirrevisionState } from "@/lib/birrevision/types";
import { createClient } from "@/lib/supabase/browser";
import { formatBirre } from "@/lib/scoring/format";

function clockLabel(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function formatSalsicce(value: number): string {
  return `${new Intl.NumberFormat("it-IT").format(value)} 🌭`;
}

export function BirrevisionGame({ initial, viewerId }: { initial: BirrevisionState; viewerId: string }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [clock, setClock] = useState<ClockSync | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const [audioStatus, setAudioStatus] = useState<
    "idle" | "loading" | "ready" | "playing" | "blocked" | "error"
  >("idle");
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [audioRetry, setAudioRetry] = useState(0);
  const [answerKey, setAnswerKey] = useState(0);
  const clockRef = useRef<ClockSync | null>(null);
  const loadedFor = useRef<string | null>(null);
  const bufferFor = useRef<AudioBuffer | null>(null);
  const playingFor = useRef<string | null>(null);
  const controller = useRef<PlaybackController | null>(null);

  useEffect(() => {
    // The server periodically re-renders this page with fresh authoritative
    // state; adopt it after the current render so effects stay asynchronous.
    void Promise.resolve().then(() => setState(initial));
  }, [initial]);

  const current = useMemo(
    () => state.rounds.find((round) => round.id === state.currentRoundId) ?? null,
    [state.rounds, state.currentRoundId],
  );
  const lastRevealed = useMemo(
    () => [...state.rounds].reverse().find((round) => round.status === "revealed") ?? null,
    [state.rounds],
  );

  const refresh = useCallback(async () => {
    try {
      const result = await syncBirrevision(state.id);
      if (result.state) setState(result.state);
    } catch {
      // A refresh racing with navigation is harmless; the server state is
      // re-read on the next load or Realtime event.
    }
  }, [state.id]);

  useEffect(() => {
    let active = true;
    void syncServerClock().then((sync) => {
      if (!active) return;
      clockRef.current = sync;
      setClock(sync);
    });
    const beat = () => {
      void birrevisionHeartbeat(state.id);
      void syncServerClock(true).then((sync) => {
        if (!active) return;
        clockRef.current = sync;
        setClock(sync);
      });
    };
    const timer = setInterval(beat, 15_000);
    window.addEventListener("focus", beat);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", beat);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [state.id]);

  // iOS/desktop browsers keep a new AudioContext suspended until a user
  // gesture. Unlock it on the first interaction with the game screen.
  useEffect(() => {
    if (isAudioContextRunning()) void Promise.resolve().then(() => setAudioUnlocked(true));
    const unlock = () => {
      void resumeAudioContext().then(() => {
        if (isAudioContextRunning()) void Promise.resolve().then(() => setAudioUnlocked(true));
      });
    };
    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const signal = () => {
      if (!active) return;
      if (debounce) clearTimeout(debounce);
      // Deadline timers and sync cover missed events; this is only a wake-up.
      debounce = setTimeout(() => void refresh(), 150);
    };
    const channel = supabase.channel(`birrevision-room-${state.id}`);
    for (const table of ["birrevision_games", "birrevision_rounds", "birrevision_events"]) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `game_id=eq.${state.id}` },
        signal,
      );
    }
    channel.subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        controller.current?.resync();
        void refresh();
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      if (debounce) clearTimeout(debounce);
      window.removeEventListener("focus", onVisible);
      void supabase.removeChannel(channel);
      controller.current?.stop();
    };
  }, [state.id, refresh]);

  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // Automatic, server-authoritative transition at each stored deadline.
  useEffect(() => {
    if (!current || state.phase !== "playing") return;
    const deadline =
      current.status === "scheduled" ? current.startAt : current.status === "playing" ? current.revealAt : null;
    if (!deadline) return;
    const sync = clockRef.current;
    const delay = new Date(deadline).getTime() - (sync ? serverNow(sync) : Date.now());
    const fire = async () => {
      const form = new FormData();
      form.set("game_id", state.id);
      form.set("round_id", current.id);
      form.set("deadline", deadline);
      const result = await advanceBirrevision(BIRREVISION_INITIAL_STATE, form);
      if (result.state) setState(result.state);
    };
    if (delay <= 0) {
      void fire();
      return;
    }
    const timer = setTimeout(() => void fire(), delay);
    return () => clearTimeout(timer);
  }, [current, state.phase, state.id, clock]);

  // Preload during the countdown so the buffer is ready before start_at.
  // This effect is keyed to the clip identity, not to the full round object,
  // so unrelated Realtime refreshes never cancel an in-flight download.
  useEffect(() => {
    if (!current || !current.clipUrl || !audioUnlocked) return;
    const key = `${current.id}:${current.clipUrl}`;
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    const roundId = current.id;
    const clipUrl = current.clipUrl;
    void Promise.resolve().then(() => {
      setAudioStatus("loading");
      setAudioError("");
    });

    void (async () => {
      try {
        const sync = clockRef.current ?? (await syncServerClock(true));
        if (!clockRef.current) clockRef.current = sync;
        setClock(sync);
        const loaded = await loadClip(clipUrl, roundId);
        bufferFor.current = loaded.buffer;
        setAudioStatus("ready");
      } catch (error) {
        loadedFor.current = null;
        bufferFor.current = null;
        setAudioStatus("error");
        setAudioError(error instanceof Error ? error.message : "Audio non caricato.");
      }
    })();
  }, [current, current?.id, current?.clipUrl, audioUnlocked, audioRetry]);

  // Schedule playback once the shared clip is buffered and the round starts.
  useEffect(() => {
    if (!current || current.status !== "playing" || !current.startAt || !audioUnlocked) return;
    if (playingFor.current === current.id) return;
    const key = `${current.id}:${current.clipUrl ?? ""}`;
    if (!bufferFor.current || loadedFor.current !== key) return;
    playingFor.current = current.id;
    const sync = clockRef.current ?? { offsetMs: 0, rttMs: Number.POSITIVE_INFINITY, sampledAt: Date.now() };
    const playback = schedulePlayback({
      roundId: current.id,
      buffer: bufferFor.current,
      clock: sync,
      startAtMs: new Date(current.startAt).getTime(),
      offsetSeconds: current.clipOffsetSeconds ?? 0,
      durationSeconds: current.clipDurationSeconds ?? 30,
    });
    controller.current = playback;
    void Promise.resolve().then(() => {
      if (playback) setAudioStatus("playing");
      else {
        setAudioStatus("error");
        setAudioError("Audio non disponibile su questo dispositivo.");
      }
    });
  }, [current, current?.id, current?.status, current?.startAt, current?.clipUrl, audioUnlocked, audioStatus]);

  // Only tear down playback when leaving this round or unmounting.
  useEffect(() => {
    const roundId = current?.id;
    return () => {
      if (playingFor.current !== roundId) return;
      controller.current?.stop();
      controller.current = null;
      playingFor.current = null;
      loadedFor.current = null;
      bufferFor.current = null;
    };
  }, [current?.id]);

  const serverTime = clock ? serverNow(clock) : tick;
  const countdown = current?.revealAt
    ? Math.max(0, new Date(current.revealAt).getTime() - serverTime)
    : 0;
  const waiting = current?.status === "scheduled" && current.startAt
    ? Math.max(0, new Date(current.startAt).getTime() - serverTime)
    : 0;
  const progress = current?.startAt && current.revealAt
    ? Math.min(100, Math.max(0, ((serverTime - new Date(current.startAt).getTime()) /
        (new Date(current.revealAt).getTime() - new Date(current.startAt).getTime())) * 100))
    : 0;
  const myAnswer = current ? state.myAnswers[current.id] : undefined;
  const canAnswer =
    current?.status === "playing" &&
    countdown > 0 &&
    !myAnswer &&
    (audioStatus === "ready" || audioStatus === "playing");
  const roundNumber = current?.roundNo ?? state.rounds.length;

  const audioUnlockNotice = (
    <div className="brv-audio-unlock">
      <p className="brv-note">Il browser richiede un tocco per avviare l’audio.</p>
      <button
        type="button"
        className="button button-dark"
        onClick={() => {
          void resumeAudioContext().then(() => {
            if (isAudioContextRunning()) void Promise.resolve().then(() => setAudioUnlocked(true));
          });
        }}
      >
        Attiva audio
      </button>
    </div>
  );

  const audioErrorNotice = (
    <div className="brv-audio-unlock">
      <p className="auth-alert" role="alert">Audio non disponibile: {audioError}</p>
      <button
        type="button"
        className="button button-outline"
        onClick={() => {
          loadedFor.current = null;
          bufferFor.current = null;
          playingFor.current = null;
          setAudioRetry((value) => value + 1);
        }}
      >
        Riprova audio
      </button>
    </div>
  );

  if (state.phase === "finished") {
    return <BirrevisionResults state={state} viewerId={viewerId} />;
  }

  const revealedRound = current?.status === "revealed" ? current : lastRevealed;

  return (
    <div className="brv-game">
      <section className="brv-game-head">
        <p className="eyebrow">GIOCA · BIRREVISION</p>
        <h1>{state.title}</h1>
        <p className="brv-round-count">
          Round {roundNumber} di {state.roundsTotal}
        </p>
        <div className="brv-score-strip">
          {state.players.map((player) => (
            <span className={player.isHost ? "brv-score-chip brv-score-chip--host" : "brv-score-chip"} key={player.userId}>
              {player.displayName} {formatSalsicce(player.salsicce)}
            </span>
          ))}
        </div>
      </section>

      <BirrevisionBackLink />

      {state.phase === "paused" ? (
        <section className="brv-panel">
          <h2>Partita in pausa</h2>
          <p className="brv-note">Nessun giocatore è connesso. Il round in corso è stato annullato senza 🌭. Torna quando qualcuno si ricollega.</p>
        </section>
      ) : null}

      {revealedRound ? (
        <section className="brv-panel brv-reveal">
          <p className="eyebrow">RISULTATO DEL ROUND {revealedRound.roundNo}</p>
          <h2>{state.reveals[revealedRound.id]?.title ?? "Brano"}</h2>
          <p className="brv-artist">{state.reveals[revealedRound.id]?.artist ?? ""}</p>
          <ul className="brv-answer-list">
            {(state.visibleAnswers[revealedRound.id] ?? []).map((answer) => (
              <li key={answer.userId}>
                <strong>{answer.displayName}</strong>
                <span>{answer.title} — {answer.artist}</span>
                <span className="brv-metric">{formatSalsicce(answer.salsicce)}</span>
              </li>
            ))}
          </ul>
          {current?.status === "scheduled" ? (
            <p className="brv-note">Il prossimo brano parte tra {clockLabel(waiting)}.</p>
          ) : null}
        </section>
      ) : null}

      {current && current.status === "scheduled" ? (
        <section className="brv-panel brv-stage">
          <p className="eyebrow">IL BRANO PARTE TRA</p>
          <p className="brv-countdown" role="timer">{clockLabel(waiting)}</p>
          {audioStatus === "loading" ? <p className="brv-note">Precaricamento audio…</p> : null}
          {audioStatus === "ready" ? <p className="brv-note brv-note--good">Audio pronto · in attesa del via</p> : null}
          {audioStatus === "blocked" ? audioUnlockNotice : null}
          {audioStatus === "error" ? audioErrorNotice : null}
          <div className="brv-progress" role="img" aria-label="Attesa prima del brano">
            <span style={{ width: `${Math.min(100, (1 - waiting / Math.max(state.leadSeconds, 1)) * 100)}%` }} />
          </div>
        </section>
      ) : null}

      {current && current.status === "playing" ? (
        <section className="brv-panel brv-stage">
          <p className="eyebrow">ASCOLTA E INDOVINA</p>
          <p className="brv-countdown" role="timer">{clockLabel(countdown)}</p>
          <div className="brv-progress" role="img" aria-label="Tempo rimasto per rispondere">
            <span style={{ width: `${progress}%` }} />
          </div>
          {audioStatus === "blocked" ? audioUnlockNotice : null}
          {audioStatus === "loading" ? <p className="brv-note">Caricamento audio…</p> : null}
          {audioStatus === "ready" ? <p className="brv-note">Avvio della riproduzione…</p> : null}
          {audioStatus === "playing" ? <p className="brv-note brv-note--good">Audio pronto · riproduzione sincronizzata</p> : null}
          {audioStatus === "error" ? audioErrorNotice : null}
          {myAnswer ? (
            <p className="auth-note" role="status">Risposta inviata: {myAnswer.title} — {myAnswer.artist}</p>
          ) : (
            <BirrevisionActionForm
              key={answerKey}
              action={submitBirrevisionAnswer}
              gameId={state.id}
              fields={[{ name: "round_id", value: current.id }]}
              buttons={[{ label: "Invia risposta", disabled: !canAnswer }]}
              onResolved={(result) => {
                if (result.state) setState(result.state);
                setAnswerKey((value) => value + 1);
              }}
              compact
            >
              <label className="field">
                <span>Titolo della canzone</span>
                <input name="title" required maxLength={120} disabled={!canAnswer} autoComplete="off" />
              </label>
              <label className="field">
                <span>Artista</span>
                <input name="artist" required maxLength={120} disabled={!canAnswer} autoComplete="off" />
              </label>
            </BirrevisionActionForm>
          )}
        </section>
      ) : null}

      <section className="brv-panel">
        <h2>Classifica</h2>
        <ol className="ranking-list">
          {[...state.players]
            .sort((a, b) => b.salsicce - a.salsicce || a.userId.localeCompare(b.userId))
            .map((player, index) => (
              <li key={player.userId}>
                <span className="rank-number">{index + 1}°</span>
                <span className="rank-name">{player.displayName}</span>
                <span className="brv-metric">{formatSalsicce(player.salsicce)}</span>
              </li>
            ))}
        </ol>
      </section>

      <section className="brv-panel">
        <h2>Gestione partita</h2>
        <div className="review-buttons">
          <ConfirmAction
            action={leaveBirrevisionGame}
            initial={BIRREVISION_INITIAL_STATE}
            label="Esci dalla partita"
            confirmLabel="Esci"
            description="Abbandoni la partita: le risposte di questo round non saranno valutate e non riceverai premi."
            fields={{ game_id: state.id }}
            className="button button-outline"
            onSuccess={() => router.push("/play/birrevision")}
          />
          {state.isHost ? (
            <ConfirmAction
              action={cancelBirrevision}
              initial={BIRREVISION_INITIAL_STATE}
              label="Annulla la partita"
              confirmLabel="Annulla la partita"
              description="La partita verrà chiusa per tutti. Nessuna Salsicca sarà convertita in Birre."
              fields={{ game_id: state.id }}
              className="button button-danger"
              onSuccess={() => router.push("/play/birrevision")}
            />
          ) : null}
        </div>
      </section>

      {diagnosticsEnabled ? <DiagnosticsPanel roundId={current?.id ?? state.id} /> : null}
    </div>
  );
}

function DiagnosticsPanel({ roundId }: { roundId: string }) {
  return (
    <details className="brv-diagnostics">
      <summary>Diagnostica audio (sviluppo)</summary>
      <pre>{JSON.stringify(birrevisionDiagnostics.get(roundId), null, 2)}</pre>
      <button
        type="button"
        className="button button-outline"
        onClick={() => {
          console.table(birrevisionDiagnostics.export());
        }}
      >
        Esporta metriche in console
      </button>
    </details>
  );
}

function BirrevisionResults({ state, viewerId }: { state: BirrevisionState; viewerId: string }) {
  const myStanding = state.standings.find((entry) => entry.userId === viewerId);
  const winners = state.standings.filter((entry) => entry.isWinner);
  return (
    <div className="brv-results">
      <section className="brv-results-hero">
        <p className="eyebrow">GIOCA · BIRREVISION</p>
        <h1>Finale!</h1>
        <p className="brv-tagline">
          {winners.map((winner) => winner.displayName).join(" e ")} {winners.length === 1 ? "vince" : "vincono"} la serata.
        </p>
      </section>
      <BirrevisionBackLink />
      <section className="brv-panel">
        <h2>Classifica finale</h2>
        <ol className="ranking-list">
          {state.standings.map((entry) => (
            <li key={entry.userId}>
              <span className="rank-number">{entry.position}°</span>
              <span className="rank-name">
                {entry.displayName}
                {entry.isWinner ? <small className="brv-winner-tag">Vincitore</small> : null}
              </span>
              <span className="brv-metric">{formatSalsicce(entry.salsicce)}</span>
              <span className="brv-metric">{entry.answeredCount} risposte</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="brv-panel">
        <h2>I brani della serata</h2>
        {state.rounds.filter((round) => state.reveals[round.id]).length === 0 ? (
          <p className="brv-empty">Nessun brano rivelato in questa partita.</p>
        ) : (
          <ol className="brv-song-recap">
            {state.rounds
              .filter((round) => state.reveals[round.id])
              .map((round) => (
                <li key={round.id}>
                  <p className="eyebrow">ROUND {round.roundNo}</p>
                  <strong>{state.reveals[round.id].title}</strong>
                  <span className="brv-artist">{state.reveals[round.id].artist}</span>
                  <ul className="brv-answer-list">
                    {(state.visibleAnswers[round.id] ?? []).map((answer) => (
                      <li key={answer.userId}>
                        <strong>{answer.displayName}</strong>
                        <span>{answer.title} — {answer.artist}</span>
                        <span className="brv-metric">{formatSalsicce(answer.salsicce)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
          </ol>
        )}
      </section>

      {state.myReward ? (
        <section className="brv-panel brv-conversion">
          <h2>La tua conversione</h2>
          <p>
            {formatSalsicce(state.myReward.eligibleSalsicce)} ÷ {state.myReward.conversionRate} ={" "}
            <strong>{formatBirre(state.myReward.birreAwarded)}</strong>
          </p>
          <p className="brv-note">
            Resto: {formatSalsicce(state.myReward.salsicceRemainder)}. Il limite giornaliero di 100 🍺
            può ridurre la conversione.
          </p>
        </section>
      ) : (
        <section className="brv-panel">
          <p className="brv-note">
            {myStanding?.isWinner
              ? "La conversione sarà registrata a breve."
              : "Solo i vincitori convertono le proprie Salsicce in Birre."}
          </p>
        </section>
      )}
      <div className="review-buttons">
        <Link href="/play/birrevision" className="button button-dark">
          Gioca ancora
        </Link>
        <Link href="/play" className="button button-outline">
          ← Torna a Gioca
        </Link>
      </div>
    </div>
  );
}
