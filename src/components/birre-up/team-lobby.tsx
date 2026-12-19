"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/browser";
import {
  birreUpCreateMatch,
  birreUpJoinOpenMatch,
  birreUpMatchState,
  birreUpOpenMatches,
  birreUpSetReady,
  birreUpStartMatch,
  type OpenMatch,
} from "@/lib/birre-up/team-actions";
import type { TeamMatchState } from "@/lib/birre-up/team-types";
import { TeamGame } from "./team-game";

const DURATIONS = [
  { seconds: 300, label: "5 minuti" },
  { seconds: 600, label: "10 minuti" },
  { seconds: 900, label: "15 minuti" },
  { seconds: 1200, label: "20 minuti" },
];

export function TeamLobby({ onBack }: { onBack: () => void }) {
  const [duration, setDuration] = useState(600);
  const [openMatches, setOpenMatches] = useState<OpenMatch[]>([]);
  const [match, setMatch] = useState<TeamMatchState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewerId, setViewerId] = useState("");

  useEffect(() => {
    void createClient().auth.getUser().then(({ data }) => setViewerId(data.user?.id ?? ""));
    void birreUpOpenMatches().then(setOpenMatches);
  }, []);

  useEffect(() => {
    const matchId = match?.matchId;
    if (!matchId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`birre-up-lobby:${matchId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "birre_up_matches" }, () => {
        void birreUpMatchState(matchId).then((result) => {
          if (result.ok) setMatch(result.state);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "birre_up_match_players" }, () => {
        void birreUpMatchState(matchId).then((result) => {
          if (result.ok) setMatch(result.state);
        });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [match?.matchId]);

  async function createMatch() {
    setBusy(true);
    setError(null);
    const result = await birreUpCreateMatch(duration);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    const state = await birreUpMatchState(result.matchId);
    if (state.ok) setMatch(state.state);
  }

  async function joinOpenMatch(matchId: string) {
    setBusy(true);
    setError(null);
    const result = await birreUpJoinOpenMatch(matchId);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setMatch(result.state);
  }

  async function toggleReady() {
    if (!match) return;
    const ready = !match.players.find((player) => player.userId === viewerId)?.ready;
    const result = await birreUpSetReady(match.matchId, ready);
    if (result.ok) setMatch(result.state);
    else setError(result.error);
  }

  async function startMatch() {
    if (!match) return;
    setBusy(true);
    const result = await birreUpStartMatch(match.matchId);
    setBusy(false);
    if (result.ok) setMatch(result.state);
    else setError(result.error);
  }

  if (match?.status === "active" || match?.status === "finished") {
    return <TeamGame initial={match} onExit={onBack} />;
  }

  return (
    <div className="bu-team-lobby">
      <p className="eyebrow">GIOCA · A SQUADRE</p>
      <h1>Birre Up! — A Squadre</h1>
      <p className="bu-tagline">
        Birre contro Salsicce, tutti legati da una catena. La squadra che arriva prima al portale
        vince; allo scadere del tempo conta l&apos;altitudine più alta raggiunta da un suo membro.
      </p>

      {error ? <p className="bu-modal-error" role="alert">{error}</p> : null}

      {!match ? (
        <div className="bu-mode-grid">
          <section className="bu-mode-card">
            <h2>Crea una stanza</h2>
            <label className="field">
              <span>Durata della partita</span>
              <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
                {DURATIONS.map((item) => (
                  <option key={item.seconds} value={item.seconds}>{item.label}</option>
                ))}
              </select>
            </label>
            <button type="button" className="button" onClick={createMatch} disabled={busy}>
              Crea la stanza
            </button>
          </section>
          <section className="bu-mode-card">
            <h2>Stanze aperte</h2>
            <p className="muted">Qualsiasi membro può entrare, senza codice.</p>
            {openMatches.length === 0 ? (
              <p className="muted">Nessuna stanza aperta al momento.</p>
            ) : (
              <ul className="bu-open-matches">
                {openMatches.map((open) => (
                  <li key={open.matchId}>
                    <span>
                      {DURATIONS.find((item) => item.seconds === open.durationSeconds)?.label} · {open.playerCount}/8 giocatori
                    </span>
                    <button type="button" className="button" onClick={() => joinOpenMatch(open.matchId)} disabled={busy}>
                      Entra
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <section className="bu-records">
          <h2>Stanza {match.code}</h2>
          <p className="muted">
            Durata: {DURATIONS.find((item) => item.seconds === match.durationSeconds)?.label}
          </p>
          {(["birre", "salsicce"] as const).map((team) => (
            <div key={team} className="bu-team-block">
              <h3 className={team === "birre" ? "birre-text" : "salsicce-text"}>
                {team === "birre" ? "Birre" : "Salsicce"}
              </h3>
              <ul>
                {match.players
                  .filter((player) => player.team === team)
                  .map((player) => (
                    <li key={player.userId}>
                      {player.userId === match.hostId ? "⭐ " : ""}
                      {player.ready ? "✅ " : "⏳ "}
                      {player.userId === viewerId ? "Tu" : player.userId.slice(0, 8)}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          <div className="bu-modal-actions">
            <button type="button" className="button outline" onClick={toggleReady}>Pronto</button>
            {match.hostId ? (
              <button type="button" className="button" onClick={startMatch} disabled={busy}>
                Avvia la partita
              </button>
            ) : null}
          </div>
          <p className="bu-footnote">La stanza è aperta a tutti i membri del gruppo.</p>
        </section>
      )}

      <button type="button" className="button quiet" onClick={onBack}>Torna a Birre Up!</button>
    </div>
  );
}
