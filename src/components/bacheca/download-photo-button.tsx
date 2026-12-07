"use client";

import { useState } from "react";

type DownloadPhotoButtonProps = {
  url: string | null;
  fileName: string;
};

/**
 * Saves one board photo to the member's device. The image lives in a private
 * bucket, so it is fetched into a blob first: a cross-origin `download` link
 * would navigate instead of saving. iOS uses the native share sheet where the
 * member can choose "Salva immagine".
 */
export function DownloadPhotoButton({ url, fileName }: DownloadPhotoButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!url || busy) return;
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("signed image fetch failed");

      const blob = await response.blob();
      const file = new File([blob], fileName, {
        type: blob.type || "image/jpeg",
      });

      if (
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (shareError) {
          if (shareError instanceof DOMException && shareError.name === "AbortError") {
            return;
          }
          // A failed share still has the direct-download path below.
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (downloadError) {
      console.error("[bacheca] photo download failed", {
        message:
          downloadError instanceof Error ? downloadError.message : "unknown",
      });
      setError(
        "Non siamo riusciti a salvare la foto. Apri l’immagine e tieni premuto per salvarla.",
      );
      window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bacheca-download">
      <button
        className="button button-outline bacheca-small-button"
        type="button"
        onClick={save}
        disabled={!url || busy}
        aria-label={`Scarica ${fileName}`}
      >
        {busy ? "Salvataggio…" : "Scarica foto"}
      </button>
      {error ? (
        <p className="auth-alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
