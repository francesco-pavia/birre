"use client";

import { useActionState } from "react";

import { MusicToggle } from "@/components/music-toggle";
import { NotificationSettings } from "@/components/notification-settings";
import { SoundEffectsToggle } from "@/components/sound-effects-toggle";
import { MusicVolumeSlider, SoundVolumeSlider } from "@/components/volume-slider";
import type { DailyActionState } from "@/lib/daily/actions";
import type { NotificationPreferences } from "@/lib/notifications/data";
import {
  removeProfilePhoto,
  saveProfilePhoto,
  updateProfile,
} from "@/lib/profile/actions";
import { useActionSound } from "@/lib/ui/use-action-sound";

const INITIAL: DailyActionState = { status: "idle" };

function Message({ state }: { state: DailyActionState }) {
  useActionSound(state);
  if (state.status === "error") {
    return (
      <p className="auth-alert" role="alert">
        {state.message}
      </p>
    );
  }
  if (state.status === "saved") {
    return (
      <p className="auth-note" role="status">
        {state.message}
      </p>
    );
  }
  return null;
}

export function ProfileEditor({
  displayName,
  nickname,
  bio,
  avatarUrl,
}: {
  displayName: string;
  nickname: string | null;
  bio: string | null;
  avatarUrl: string | null;
}) {
  const [textState, textAction, textPending] = useActionState(updateProfile, INITIAL);
  const [photoState, photoAction, photoPending] = useActionState(saveProfilePhoto, INITIAL);
  const [removeState, removeAction, removePending] = useActionState(
    removeProfilePhoto,
    INITIAL,
  );

  return (
    <details className="settings-collapsible">
      <summary>
        <h2>Modifica il profilo</h2>
        <span className="settings-chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div className="settings-collapsible-body">
        <form action={textAction} className="form-stack">
        <label className="field">
          <span>Nome visualizzato</span>
          <input
            name="display_name"
            defaultValue={displayName}
            required
            minLength={1}
            maxLength={50}
          />
        </label>
        <label className="field">
          <span>Soprannome (facoltativo)</span>
          <input name="nickname" defaultValue={nickname ?? ""} maxLength={30} />
        </label>
        <label className="field">
          <span>Bio (facoltativa)</span>
          <textarea name="bio" defaultValue={bio ?? ""} maxLength={500} />
        </label>
        <button className="button button-dark" type="submit" disabled={textPending}>
          {textPending ? "Salvo…" : "Salva profilo"}
        </button>
        <Message state={textState} />
      </form>

      <div className="settings-subsection">
        <h3>Foto del profilo</h3>
        {avatarUrl ? (
          // Private, short-lived signed URL: keep it out of the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="profile-avatar-preview"
            src={avatarUrl}
            alt="La tua foto del profilo"
            width={72}
            height={72}
          />
        ) : (
          <p className="muted">Mostri ancora solo le iniziali.</p>
        )}
        <form action={photoAction} className="form-stack">
          <label className="field">
            <span>Scegli una foto</span>
            <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
          </label>
          <button className="button button-outline" type="submit" disabled={photoPending}>
            {photoPending ? "Carico…" : "Carica foto"}
          </button>
          <Message state={photoState} />
        </form>
        {avatarUrl ? (
          <form action={removeAction}>
            <button className="text-link danger" type="submit" disabled={removePending}>
              {removePending ? "Rimuovo…" : "Rimuovi foto"}
            </button>
            <Message state={removeState} />
          </form>
        ) : null}
        </div>
      </div>
    </details>
  );
}

export function SettingsPanel({
  joinedAt,
  preferences,
  vapidPublicKey,
}: {
  joinedAt: string;
  preferences: NotificationPreferences;
  vapidPublicKey: string | null;
}) {
  const joined = new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(joinedAt));

  return (
    <details className="settings-collapsible">
      <summary>
        <h2>Preferenze</h2>
        <span className="settings-chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div className="settings-collapsible-body">
        <dl className="settings-facts">
          <div>
            <dt>Iscritto dal</dt>
            <dd>{joined}</dd>
          </div>
          <div>
            <dt>Effetti sonori</dt>
            <dd>
              <SoundEffectsToggle />
              <SoundVolumeSlider />
            </dd>
          </div>
          <div>
            <dt>Musica di sottofondo</dt>
            <dd>
              <MusicToggle />
              <MusicVolumeSlider />
            </dd>
          </div>
          <div>
            <dt>Privacy</dt>
            <dd>
              <a className="text-link" href="/privacy">
                Come gestiamo i dati del gruppo
              </a>
            </dd>
          </div>
          <div>
            <dt>Installazione</dt>
            <dd>
              Su iPhone: Condividi → Aggiungi a Home. Su Android: Aggiungi a schermata
              Home dal browser. L’app funziona solo online.
            </dd>
          </div>
        </dl>

        <NotificationSettings preferences={preferences} vapidPublicKey={vapidPublicKey} />
      </div>
    </details>
  );
}
