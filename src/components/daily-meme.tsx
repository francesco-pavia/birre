"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import type { DailyActionState } from "@/lib/daily/actions";
import { proposeMemeTemplate, submitDailyMeme, voteDailyMeme } from "@/lib/daily/actions";
import { FormatMotif } from "@/components/format-motif";
import type { DailyActivityView } from "@/lib/daily/data";
import { captionSvg } from "@/lib/daily/meme-captions";
import {
  DEFAULT_CAPTION_STYLE,
  LIMITS,
  MEME_CAPTION_ALIGNS,
  MEME_CAPTION_COLOR_NAMES,
  MEME_CAPTION_COLORS,
  MEME_CAPTION_MAX,
  MEME_TEXT_MAX,
  normalizeCaptions,
  type MemeCaption,
  type MemeCaptionAlign,
  type MemeCaptionColor,
} from "@/lib/daily/meme-caption-types";
import { loadMemeFont } from "@/lib/daily/meme-font-client";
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

function newCaption(y: number): MemeCaption {
  return { ...DEFAULT_CAPTION_STYLE, text: "", y };
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  display: string;
}) {
  return (
    <label className="meme-control">
      <span>{label} <b>{display}</b></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function Swatches({
  label,
  value,
  onChange,
}: {
  label: string;
  value: MemeCaptionColor;
  onChange: (value: MemeCaptionColor) => void;
}) {
  return (
    <div className="meme-swatches" role="group" aria-label={label}>
      <span className="meme-control-label">{label}</span>
      <div className="meme-swatches-row">
        {MEME_CAPTION_COLOR_NAMES.map((name) => (
          <button
            type="button"
            key={name}
            className={`meme-swatch${value === name ? " selected" : ""}`}
            style={{ backgroundColor: MEME_CAPTION_COLORS[name] }}
            aria-label={`${label}: ${name}`}
            aria-pressed={value === name}
            onClick={() => onChange(name)}
          />
        ))}
      </div>
    </div>
  );
}

function MemeEditor({ templateUrl, captions, setCaptions }: {
  templateUrl: string;
  captions: MemeCaption[];
  setCaptions: (captions: MemeCaption[]) => void;
}) {
  const [font, setFont] = useState<Awaited<ReturnType<typeof loadMemeFont>> | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [selected, setSelected] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ index: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    let active = true;
    loadMemeFont().then((loaded) => { if (active) setFont(loaded); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setSize({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = templateUrl;
  }, [templateUrl]);

  const preview = useMemo(() => {
    if (!font || !size) return null;
    const svg = captionSvg(font, normalizeCaptions(captions), {
      ...size,
      fontSize: Math.round(size.width / 15),
    });
    return `data:image/svg+xml;base64,${btoa(svg)}`;
  }, [font, size, captions]);

  function update(index: number, patch: Partial<MemeCaption>) {
    setCaptions(captions.map((caption, position) => (position === index ? { ...caption, ...patch } : caption)));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>, index: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pointerX = ((event.clientX - rect.left) / rect.width) * 100;
    const pointerY = ((event.clientY - rect.top) / rect.height) * 100;
    dragRef.current = { index, dx: pointerX - captions[index].x, dy: pointerY - captions[index].y };
    setSelected(index);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const x = ((event.clientX - rect.left) / rect.width) * 100 - drag.dx;
    const y = ((event.clientY - rect.top) / rect.height) * 100 - drag.dy;
    update(drag.index, {
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
    });
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.shiftKey ? 5 : 1;
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const caption = captions[index];
    update(index, {
      x: Math.min(100, Math.max(0, caption.x + offset[0])),
      y: Math.min(100, Math.max(0, caption.y + offset[1])),
    });
  }

  const caption = captions[selected] ?? captions[0];

  return (
    <div className="meme-editor">
      <p className="daily-footnote">
        Trascina i numeri sul template per posizionare le didascalie. Con la tastiera, usa le frecce
        sulla maniglia selezionata (Shift per passi più grandi).
      </p>
      <div className="meme-editor-stage" ref={stageRef}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="meme-stage-template" src={templateUrl} alt="Template del giorno" />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="meme-preview-layer" src={preview} alt="" aria-hidden="true" />
        ) : null}
        {captions.map((item, index) => (
          <button
            type="button"
            key={index}
            className={`meme-caption-handle${selected === index ? " selected" : ""}`}
            style={{ left: `${item.x}%`, top: `${item.y}%` }}
            onPointerDown={(event) => onPointerDown(event, index)}
            onPointerMove={onPointerMove}
            onPointerUp={() => { dragRef.current = null; }}
            onPointerCancel={() => { dragRef.current = null; }}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => setSelected(index)}
            aria-label={`Didascalia ${index + 1}: trascina o usa le frecce per spostare, clicca per modificare`}
          >
            {index + 1}
          </button>
        ))}
      </div>

      <details className="meme-style-panel" open>
        <summary>Stile del testo</summary>
        <div className="meme-style-body">
          <div className="meme-caption-list">
            {captions.map((item, index) => (
              <div className={`meme-caption-row${selected === index ? " selected" : ""}`} key={index}>
                <button type="button" className="meme-caption-select" onClick={() => setSelected(index)}>
                  Testo {index + 1} {item.text ? `· ${item.text}` : "(vuoto)"}
                </button>
                <button
                  type="button"
                  className="meme-caption-remove"
                  onClick={() => {
                    setCaptions(captions.filter((_, position) => position !== index));
                    setSelected(Math.max(0, selected - 1));
                  }}
                  disabled={captions.length <= 1}
                  aria-label={`Rimuovi la didascalia ${index + 1}`}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="button button-outline"
              disabled={captions.length >= MEME_CAPTION_MAX}
              onClick={() => {
                setCaptions([...captions, newCaption(50)]);
                setSelected(captions.length);
              }}
            >
              Aggiungi testo
            </button>
          </div>

          {caption ? (
            <div className="meme-style-fields">
              <label className="field">
                <span>Testo {selected + 1}</span>
                <input
                  value={caption.text}
                  maxLength={MEME_TEXT_MAX}
                  placeholder="SCRIVI QUALCOSA..."
                  onChange={(event) => update(selected, { text: event.target.value })}
                />
              </label>

              <Swatches
                label="Colore testo"
                value={caption.color}
                onChange={(color) => update(selected, { color })}
              />
              <Swatches
                label="Colore contorno"
                value={caption.outlineColor}
                onChange={(outlineColor) => update(selected, { outlineColor })}
              />

              <Slider label="Dimensione" value={caption.scale} min={LIMITS.scale[0]} max={LIMITS.scale[1]} step={0.05}
                display={`${caption.scale.toFixed(2)}×`}
                onChange={(scale) => update(selected, { scale })} />
              <Slider label="Rotazione" value={caption.rotation} min={LIMITS.rotation[0]} max={LIMITS.rotation[1]} step={5}
                display={`${caption.rotation}°`}
                onChange={(rotation) => update(selected, { rotation })} />
              <Slider label="Spessore contorno" value={caption.outlineWidth} min={LIMITS.outlineWidth[0]} max={LIMITS.outlineWidth[1]} step={0.01}
                display={`${Math.round(caption.outlineWidth * 100)}%`}
                onChange={(outlineWidth) => update(selected, { outlineWidth })} />
              <Slider label="Spaziatura lettere" value={caption.letterSpacing} min={LIMITS.letterSpacing[0]} max={LIMITS.letterSpacing[1]} step={0.01}
                display={`${caption.letterSpacing.toFixed(2)} em`}
                onChange={(letterSpacing) => update(selected, { letterSpacing })} />
              <Slider label="Interlinea" value={caption.lineHeight} min={LIMITS.lineHeight[0]} max={LIMITS.lineHeight[1]} step={0.05}
                display={`${caption.lineHeight.toFixed(2)}`}
                onChange={(lineHeight) => update(selected, { lineHeight })} />

              <div className="meme-controls-row">
                <label className="meme-check">
                  <input type="checkbox" checked={caption.uppercase}
                    onChange={(event) => update(selected, { uppercase: event.target.checked })} />
                  MAIUSCOLO
                </label>
                <label className="meme-check">
                  <input type="checkbox" checked={caption.background}
                    onChange={(event) => update(selected, { background: event.target.checked })} />
                  Sfondo scuro
                </label>
              </div>

              <div className="meme-swatches" role="group" aria-label="Allineamento">
                <span className="meme-control-label">Allineamento</span>
                <div className="meme-swatches-row">
                  {MEME_CAPTION_ALIGNS.map((align: MemeCaptionAlign) => (
                    <button
                      type="button"
                      key={align}
                      className={`meme-align${caption.align === align ? " selected" : ""}`}
                      aria-pressed={caption.align === align}
                      onClick={() => update(selected, { align })}
                    >
                      {align === "left" ? "Sinistra" : align === "right" ? "Destra" : "Centro"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}

export function DailyMeme({ activity }: { activity: DailyActivityView }) {
  const [state, formAction, pending] = useActionState(submitDailyMeme, INITIAL);
  const [captions, setCaptions] = useState<MemeCaption[]>(() => [newCaption(10), newCaption(90)]);
  useBirreReward(activity.myPoints, "daily_meme_vote");
  const closed = activity.status === "closed";
  const topVotes = Math.max(0, ...activity.memes.map((meme) => meme.votes));
  const activeCaptions = normalizeCaptions(captions);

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

      {!closed && !activity.myMemeId && activity.memeTemplateUrl ? (
        <form action={formAction} className="meme-form">
          <input type="hidden" name="activity_id" value={activity.id} />
          <input type="hidden" name="captions" value={JSON.stringify(activeCaptions)} />
          <MemeEditor
            templateUrl={activity.memeTemplateUrl}
            captions={captions}
            setCaptions={setCaptions}
          />
          <button className="button button-dark" type="submit" disabled={pending || activeCaptions.length === 0}>
            {pending ? "Creo…" : "Crea il tuo meme"}
          </button>
          <Message state={state} />
        </form>
      ) : (
        !closed && activity.myMemeId ? (
          <p className="daily-footnote">Hai già inviato il tuo meme. Puoi ancora votare gli altri.</p>
        ) : null
      )}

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
