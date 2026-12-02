"""Process the user-provided page-turn recording into public/sounds/journal.wav.

The source has long quiet stretches; this script keeps only the audible page
turn, gates the remaining low-level noise, normalises the peak and adds short
edge fades so playback never clicks. It needs numpy and either `ffmpeg` on PATH
or the `imageio-ffmpeg` Python package.

Usage:
    python scripts/process-journal-sound.py [source.m4a] [journal.wav]
"""

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

SAMPLE_RATE = 22_050
FRAME = int(0.01 * SAMPLE_RATE)  # 10 ms analysis frames
PADDING = int(0.03 * SAMPLE_RATE)  # keep 30 ms around the audible segment
FADE = int(0.006 * SAMPLE_RATE)  # 6 ms edge fades


def ffmpeg_binary() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError as exc:  # pragma: no cover - setup issue, not app logic
        raise SystemExit("Install ffmpeg or `pip install imageio-ffmpeg`") from exc


def frame_rms(samples: np.ndarray) -> np.ndarray:
    count = len(samples) // FRAME
    if count == 0:
        return np.array([0.0])
    frames = samples[: count * FRAME].reshape(count, FRAME)
    return np.sqrt(np.mean(frames**2, axis=1))


def audible_span(samples: np.ndarray) -> tuple[int, int]:
    rms = frame_rms(samples)
    threshold = max(0.01, float(np.max(rms)) * 0.06)
    active = np.flatnonzero(rms > threshold)
    if active.size == 0:
        raise SystemExit("No audible section found in the source recording")
    start = max(0, int(active[0]) * FRAME - PADDING)
    end = min(len(samples), (int(active[-1]) + 1) * FRAME + PADDING)
    return start, end


def smooth_gate(samples: np.ndarray, threshold: float) -> np.ndarray:
    rms = frame_rms(samples)
    active = rms > threshold * 0.5
    gain = np.repeat(active.astype(np.float32), FRAME)
    if len(gain) < len(samples):
        gain = np.pad(gain, (0, len(samples) - len(gain)), mode="edge")
    gain = gain[: len(samples)]

    # Ramp gain around transitions so gating never introduces a click.
    ramp = np.ones_like(gain)
    edge = int(0.004 * SAMPLE_RATE)
    changed = np.flatnonzero(np.diff(gain))
    for index in changed:
        lo = max(0, index - edge)
        hi = min(len(gain), index + edge)
        ramp[lo:hi] = np.linspace(0, 1, hi - lo)
    return samples * gain * ramp


def process(source: str | Path, destination: str | Path) -> None:
    source = Path(source)
    destination = Path(destination)
    if not source.is_file():
        raise SystemExit(f"Source not found: {source}")

    with tempfile.NamedTemporaryFile(suffix=".f32", delete=False) as handle:
        raw_path = Path(handle.name)
    try:
        subprocess.run(
            [
                ffmpeg_binary(),
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(source),
                "-ac",
                "1",
                "-ar",
                str(SAMPLE_RATE),
                "-f",
                "f32le",
                str(raw_path),
            ],
            check=True,
        )
        samples = np.fromfile(raw_path, dtype="<f4").astype(np.float32)
    finally:
        raw_path.unlink(missing_ok=True)

    if samples.size == 0:
        raise SystemExit("Decoded recording is empty")

    start, end = audible_span(samples)
    clip = samples[start:end].copy()
    threshold = max(0.01, float(np.max(frame_rms(clip))) * 0.06)
    clip = smooth_gate(clip, threshold)

    peak = float(np.max(np.abs(clip)))
    if peak > 0:
        clip = clip * (0.85 / peak)

    if len(clip) > 2 * FADE:
        clip[:FADE] *= np.linspace(0, 1, FADE)
        clip[-FADE:] *= np.linspace(1, 0, FADE)

    destination.parent.mkdir(parents=True, exist_ok=True)
    sf.write(destination, clip, SAMPLE_RATE, subtype="PCM_16")
    print(f"{destination}: {len(clip)} samples ({len(clip) / SAMPLE_RATE:.2f}s)")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    default_source = root / "scripts" / "sounds-source" / "page-turning.m4a"
    default_destination = root / "public" / "sounds" / "journal.wav"
    process(
        sys.argv[1] if len(sys.argv) > 1 else default_source,
        sys.argv[2] if len(sys.argv) > 2 else default_destination,
    )
