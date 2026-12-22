/**
 * Replaceable audio-provider abstraction.
 *
 * The database hook `private.birrevision_clip_url(clip_path)` is the server
 * side of this interface: it resolves an opaque catalogue path to the URL the
 * browser may fetch. The dev provider serves committed, public-domain audio
 * clips from `public/birrevision/audio/`. A licensed provider can replace the
 * hook with one that returns a short-lived signed URL; provider credentials
 * stay server-side and are never sent to clients.
 */
export interface BirrevisionClipDescriptor {
  url: string;
  offsetSeconds: number;
  durationSeconds: number;
}

export interface BirrevisionAudioProvider {
  readonly kind: string;
  resolveClipPath(clipPath: string): string;
}

export const devAudioProvider: BirrevisionAudioProvider = {
  kind: "dev",
  resolveClipPath(clipPath) {
    if (!clipPath.startsWith("/birrevision/audio/")) {
      throw new Error("Percorso audio non valido per il provider di sviluppo.");
    }
    return clipPath;
  },
};

const providers: Record<string, BirrevisionAudioProvider> = {
  dev: devAudioProvider,
};

export function getAudioProvider(): BirrevisionAudioProvider {
  const kind = process.env.NEXT_PUBLIC_BIRREVISION_AUDIO_PROVIDER ?? "dev";
  return providers[kind] ?? devAudioProvider;
}
