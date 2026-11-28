"use client";

import { useActionState, useState, type FormEvent } from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { proposeMemeTemplate, submitDailyMeme, voteDailyMeme } from "@/lib/daily/actions";
import { FormatMotif } from "@/components/format-motif";
import type { DailyActivityView } from "@/lib/daily/data";
import { resizeForUpload } from "@/lib/daily/resize";
import { useBirreReward } from "@/lib/ui/birre-reward";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };

function Message({ state }: { state: DailyActionState }) {
  useActionSound(state);
  if (state.status === "error") {
    return <p className="auth-alert" role="alert">{state.message}</p>;
  }
  if (state.status === "saved") {
    return <p className="auth-note" role="status">{state.message}</p>;
  }
  return null;
}

export function MemeTemplateProposal() {
  const [state, setState] = useState<DailyActionState>(INITIAL);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    try {
      const raw = new FormData(form);
      const prepared = new FormData();
      prepared.set("title", String(raw.get("title") ?? ""));
      const file = raw.get("template");
      if (file instanceof File && file.size > 0) {
        prepared.set("template", await resizeForUpload(file), "template.jpg");
      }
      const result = await proposeMemeTemplate(INITIAL, prepared);
      setState(result);
      if (result.status === "saved") form.reset();
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="crea-proposal">
      <summary>
        <FormatMotif kind="meme" variant="game" />
        <span className="crea-card-label">
          <strong>Make it Meme</strong>
          <small>Un template di sfondo con le didascalie del gruppo.</small>
        </span>
      </summary>
      <form onSubmit={onSubmit} className="form-stack">
        <label className="field">
          <span>Nome del template</span>
          <input name="title" required minLength={5} maxLength={140} placeholder="Es. Aperitivo del venerdì" />
        </label>
        <label className="field">
          <span>Immagine di sfondo (JPEG o PNG)</span>
          <input name="template" type="file" accept="image/jpeg,image/png,image/webp" required />
        </label>
        <button className="button button-dark" type="submit" disabled={pending}>
          {pending ? "Carico…" : "Aggiungi al pool"}
        </button>
        <Message state={state} />
      </form>
    </details>
  );
}

function VoteForm({ activityId, memeId }: { activityId: string; memeId: string }) {
  const [state, formAction, pending] = useActionState(voteDailyMeme, INITIAL);
  return (
    <form action={formAction} className="meme-vote">
      <input type="hidden" name="activity_id" value={activityId} />
      <input type="hidden" name="meme_id" value={memeId} />
      <button className="button button-outline" type="submit" disabled={pending}>
        {pending ? "…" : "Vota"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function DailyMeme({ activity }: { activity: DailyActivityView }) {
  const [state, formAction, pending] = useActionState(submitDailyMeme, INITIAL);
  useBirreReward(activity.myPoints, "daily_meme_vote");
  const closed = activity.status === "closed";
  const topVotes = Math.max(0, ...activity.memes.map((meme) => meme.votes));

  return (
    <section className="play-section">
      <div className="section-heading">
        <div>
          <div className="motif-heading">
            <FormatMotif kind="meme" variant="game" />
            <span className="eyebrow">{closed ? "RISULTATI" : "OGGI"}</span>
          </div>
          <h2>{activity.title}</h2>
        </div>
        <span className="season-chip">{activity.memeTotalVotes} voti</span>
      </div>
      <p className="muted section-description">
        Crea il tuo meme anonimo con il template di oggi. Ogni voto ricevuto vale 10 🍺.
        Non puoi votare il tuo meme.
      </p>

      {activity.memeTemplateUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="meme-template-preview" src={activity.memeTemplateUrl} alt="Template del giorno" />
      ) : null}

      {!closed && !activity.myMemeId ? (
        <form action={formAction} className="meme-form">
          <input type="hidden" name="activity_id" value={activity.id} />
          <label className="field">
            <span>Testo sopra</span>
            <input name="top_text" maxLength={60} placeholder="QUANDO IL GRUPPO..." />
          </label>
          <label className="field">
            <span>Testo sotto</span>
            <input name="bottom_text" maxLength={60} placeholder="...LO DICE UGUALE" />
          </label>
          <button className="button button-dark" type="submit" disabled={pending}>
            {pending ? "Creo…" : "Crea il tuo meme"}
          </button>
          <Message state={state} />
        </form>
      ) : null}

      {!closed && activity.myMemeId ? (
        <p className="daily-footnote">Hai già inviato il tuo meme. Puoi ancora votare gli altri.</p>
      ) : null}

      <div className="meme-grid">
        {activity.memes.map((meme) => {
          const mine = meme.id === activity.myMemeId;
          const winner = closed && meme.votes === topVotes && topVotes > 0;
          return (
            <article className={`meme-card${winner ? " winner" : ""}`} key={meme.id}>
              {meme.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={meme.url} alt={`Meme di ${meme.authorName ?? "un membro"}`} />
              ) : (
                <div className="meme-missing">Immagine scaduta</div>
              )}
              <div className="meme-card-foot">
                <span className="meme-author">
                  {closed
                    ? (meme.authorName ?? "Ex membro")
                    : mine
                      ? "Il tuo meme"
                      : "Anonimo"}
                </span>
                <span className="meme-votes">{meme.votes} 🍺</span>
              </div>
              {!closed && !mine ? <VoteForm activityId={activity.id} memeId={meme.id} /> : null}
              {!closed && activity.myMemeVoteId === meme.id ? (
                <span className="daily-footnote">Il tuo voto</span>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
