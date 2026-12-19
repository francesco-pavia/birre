"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { birreUpHeartbeat, birreUpMatchState, birreUpSubmitResult } from "@/lib/birre-up/team-actions";
import { subscribeTeamRealtime, type TeamPosition } from "@/lib/birre-up/team-realtime";
import type { TeamMatchState } from "@/lib/birre-up/team-types";
import type { BirreUpSnapshot } from "@/lib/birre-up/types";
import { createBirreUpInput } from "@/lib/birre-up/types";
import { createClient } from "@/lib/supabase/browser";

const GameCanvas = dynamic(() => import("./engine/game-canvas"), {
  ssr: false,
  loading: () => <div className="bu-loading">Carico la partita…</div>,
});

const INITIAL: BirreUpSnapshot = {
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

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
}

export function TeamGame({ initial, onExit }: { initial: TeamMatchState; onExit: () => void }) {
  const [state, setState] = useState(initial);
  const [snapshot, setSnapshot] = useState(INITIAL);
  const [remaining, setRemaining] = useState(() =>
    initial.endsAt ? Math.max(0, new Date(initial.endsAt).getTime() - Date.now()) : 0,
  );
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshotRef = useRef(INITIAL);
  const inputRef = useRef(createBirreUpInput());
  const remoteRef = useRef(new Map<string, TeamPosition>());
  const realtimeRef = useRef<ReturnType<typeof subscribeTeamRealtime> | null>(null);
  const viewerIdRef = useRef("");
  const [viewerId, setViewerId] = useState("");
  const submittedRef = useRef(false);

  const teammateIds = useMemo(
    () =>
      state.players
        .filter((player) => player.team === state.viewerTeam && player.userId !== viewerId)
        .map((player) => player.userId),
    [state.players, state.viewerTeam, viewerId],
  );

  useEffect(() => {
    void createClient().auth.getUser().then(({ data }) => {
      const id = data.user?.id ?? "";
      viewerIdRef.current = id;
      setViewerId(id);
    });
  }, []);

  useEffect(() => {
    if (!viewerId) return;
    const connection = subscribeTeamRealtime(initial.matchId, viewerId, {
      onPosition: (position) => remoteRef.current.set(position.userId, position),
      onPresence: (online) => {
        for (const id of remoteRef.current.keys()) {
          if (!online.includes(id)) remoteRef.current.delete(id);
        }
      },
    });
    realtimeRef.current = connection;
    return () => connection.unsubscribe();
  }, [initial.matchId, viewerId]);

  useEffect(() => {
    if (state.status !== "active") return;
    const poll = window.setInterval(() => {
      void birreUpMatchState(initial.matchId).then((result) => {
        if (result.ok) setState(result.state);
      });
    }, 2000);
    const heartbeat = window.setInterval(() => void birreUpHeartbeat(initial.matchId), 15000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(heartbeat);
    };
  }, [initial.matchId, state.status]);

  useEffect(() => {
    if (state.status !== "active" || !state.endsAt) return;
    const timer = window.setInterval(() => {
      setRemaining(Math.max(0, new Date(state.endsAt!).getTime() - Date.now()));
    }, 250);
    return () => window.clearInterval(timer);
  }, [state.status, state.endsAt]);

  const submit = useCallback(async (portal: boolean) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitted(true);
    const result = await birreUpSubmitResult(
      initial.matchId,
      snapshotRef.current.maxAltitude,
      snapshotRef.current.salsicce,
      portal,
    );
    if (!result.ok) {
      setError(result.error);
      submittedRef.current = false;
      setSubmitted(false);
      return;
    }
    setState(result.state);
  }, [initial.matchId]);

  useEffect(() => {
    if (snapshot.portalReached && state.status === "active") void submit(true);
  }, [snapshot.portalReached, state.status, submit]);

  useEffect(() => {
    if (state.status === "active" && remaining === 0 && !submitted) void submit(false);
  }, [remaining, state.status, submitted, submit]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`birre-up-match:${initial.matchId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "birre_up_matches" }, () => {
        void birreUpMatchState(initial.matchId).then((result) => {
          if (result.ok) setState(result.state);
        });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [initial.matchId]);

  const winner = state.winnerTeam;
  const viewerTeam = state.viewerTeam ?? "birre";

  return (
    <div className="bu-overlay">
      <GameCanvas
        inputRef={inputRef}
        paused={state.status !== "active"}
        quality="low"
        onSnapshot={(next) => {
          snapshotRef.current = next;
          setSnapshot(next);
        }}
        onLocalPosition={(position) => {
          realtimeRef.current?.send({
            userId: viewerIdRef.current,
            ...position,
            altitude: Math.max(0, position.y - 1),
            salsicce: snapshotRef.current.salsicce,
            portal: snapshotRef.current.portalReached,
          });
        }}
        team={{
          userId: viewerId,
          team: viewerTeam,
          remoteRef,
          teammateIds,
        }}
      />

      <div className="bu-team-hud">
        <span className={`bu-team-label ${viewerTeam}`}>
          {viewerTeam === "birre" ? "Birre" : "Salsicce"}
        </span>
        <strong role="timer">{clock(remaining)}</strong>
        <span>{Math.round(snapshot.maxAltitude)} m</span>
      </div>
      {error ? <p className="bu-modal-error" role="alert">{error}</p> : null}
      {submitted && state.status === "active" ? <p className="bu-team-wait">Risultato inviato…</p> : null}

      {state.status === "finished" ? (
        <div className="bu-modal-backdrop">
          <div className="bu-modal" role="dialog" aria-modal="true">
            <p className="eyebrow">FINE PARTITA</p>
            <h2>
              {winner ? `Vince la squadra ${winner === "birre" ? "Birre" : "Salsicce"}!` : "Pareggio!"}
            </h2>
            <ol className="ranking-list">
              {[...state.players]
                .sort((a, b) => b.maxAltitude - a.maxAltitude)
                .map((player) => (
                  <li key={player.userId}>
                    <span className="rank-number">{player.maxAltitude} m</span>
                    <span className="rank-name">{player.team}</span>
                    <strong>🌭 {player.salsicce}</strong>
                  </li>
                ))}
            </ol>
            <p className="bu-modal-note">
              Le Birre di squadra sono accreditate nel tuo libretto secondo i limiti giornalieri.
            </p>
            <button type="button" className="button" onClick={onExit}>Torna a Birre Up!</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
