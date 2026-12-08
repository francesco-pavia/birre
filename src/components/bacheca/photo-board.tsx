import { ConfirmAction } from "@/components/confirm-action";
import { FormatMotif } from "@/components/format-motif";
import {
  removeMemoryBoardPhoto,
  type BachecaActionState,
} from "@/lib/bacheca/actions";
import type { BachecaMonthGroup, BachecaPhoto } from "@/lib/bacheca/data";

import { DownloadPhotoButton } from "./download-photo-button";

const DELETE_INITIAL: BachecaActionState = { status: "idle" };

function photoFileName(photo: BachecaPhoto): string {
  const month = String(photo.month).padStart(2, "0");
  return `bacheca-${photo.year}-${month}-${photo.id.slice(0, 8)}.jpg`;
}

function PhotoCard({ photo, label }: { photo: BachecaPhoto; label: string }) {
  return (
    <article className="bacheca-card">
      <div className="bacheca-photo">
        {photo.url ? (
          // A short-lived signed URL: the Next image optimizer would cache it
          // beyond its expiry.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="bacheca-image"
            src={photo.url}
            alt={photo.caption || `Foto del gruppo di ${label}`}
          />
        ) : (
          <div className="photo-missing" role="img" aria-label="Foto non disponibile">
            ✦
          </div>
        )}
      </div>
      <div className="bacheca-card-copy">
        {photo.caption ? <p className="bacheca-caption">{photo.caption}</p> : null}
        <p className="bacheca-meta">
          {photo.dateLabel} · {photo.uploaderName}
          {photo.source === "daily_photo" ? " · Foto del giorno" : ""}
        </p>
        <div className="bacheca-card-actions">
          <DownloadPhotoButton url={photo.url} fileName={photoFileName(photo)} />
          {photo.canDelete ? (
            <ConfirmAction
              action={removeMemoryBoardPhoto}
              initial={DELETE_INITIAL}
              label="Rimuovi"
              confirmLabel="Rimuovi foto"
              description="La foto sarà eliminata dalla Bacheca per tutti i membri."
              fields={{ photo_id: photo.id }}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function PhotoBoard({ groups }: { groups: BachecaMonthGroup[] }) {
  if (groups.length === 0) {
    return (
      <div className="bacheca-empty">
        <FormatMotif kind="frame" variant="game" />
        <h2>La Bacheca è ancora vuota</h2>
        <p>
          Aggiungi una foto del gruppo, oppure una foto del giorno diventerà
          parte della Bacheca appena verrà chiusa.
        </p>
      </div>
    );
  }

  return (
    <div className="bacheca-groups">
      {groups.map((group) => (
        <details className="bacheca-group" key={group.key}>
          <summary className="bacheca-month-heading">
            <h2>{group.label}</h2>
            <span className="bacheca-month-count">{group.photos.length} foto</span>
            <span className="bacheca-month-chevron" aria-hidden="true">
              ⌄
            </span>
          </summary>
          <div className="bacheca-grid">
            {group.photos.map((photo) => (
              <PhotoCard key={photo.id} photo={photo} label={group.label} />
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
