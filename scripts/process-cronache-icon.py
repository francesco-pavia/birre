"""Turn the supplied JPG journal artwork into a transparent, optimized icon.

The source has a solid black background. This script removes only the black
regions connected to the image border, keeps the dark brown outlines, crops the
artwork and writes a small WebP asset for the Home heading.

Usage:
    python scripts/process-cronache-icon.py [source.jpg] [destination.webp]
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SIZE = 256
BACKGROUND_MAX = 48
FADE_START = 10
FADE_END = BACKGROUND_MAX


def process(source: str | Path, destination: str | Path) -> None:
    source = Path(source)
    destination = Path(destination)
    if not source.is_file():
        raise SystemExit(f"Source not found: {source}")

    image = Image.open(source).convert("RGB")
    rgb = np.asarray(image, dtype=np.float32)
    maximum = rgb.max(axis=2)

    # Only near-black pixels touching the border are background. This keeps the
    # dark brown outlines inside the illustration fully opaque.
    candidates = maximum <= BACKGROUND_MAX
    labels, count = ndimage.label(candidates, structure=np.ones((3, 3), dtype=int))
    border_labels = np.unique(
        np.concatenate(
            [labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]]
        )
    )
    border_labels = border_labels[border_labels != 0]
    background = np.isin(labels, border_labels)

    alpha = np.full(maximum.shape, 255.0, dtype=np.float32)
    ramp = np.clip((maximum - FADE_START) / (FADE_END - FADE_START), 0.0, 1.0)
    alpha[background] = ramp[background] * 255.0

    rgba = np.dstack([rgb, alpha]).astype(np.uint8)
    result = Image.fromarray(rgba)
    bounds = result.getchannel("A").getbbox()
    if bounds is None:
        raise SystemExit("No visible artwork found in the source image")
    result = result.crop(bounds)
    result = result.resize((SIZE, SIZE), Image.Resampling.LANCZOS)

    destination.parent.mkdir(parents=True, exist_ok=True)
    result.save(destination, "WEBP", quality=92, method=6)
    print(f"{destination}: {bounds} -> {SIZE}x{SIZE} transparent WebP")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    default_source = root / "public" / "cronache-icon-source.jpg"
    default_destination = root / "public" / "cronache-icon.webp"
    process(
        sys.argv[1] if len(sys.argv) > 1 else default_source,
        sys.argv[2] if len(sys.argv) > 2 else default_destination,
    )
