"""Turn the supplied camera artwork into a transparent, optimized icon.

The source has a solid white background. This script removes only the near-white
regions connected to the image border, so the cream body, yellow highlights and
dark outlines stay opaque. It crops the artwork and writes a square WebP with
transparent padding for the Home heading.

Usage:
    python scripts/process-bacheca-icon.py [source.jpg] [destination.webp]
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SIZE = 256
BACKGROUND_MIN = 225
OPAQUE_MIN = 252


def process(source: str | Path, destination: str | Path) -> None:
    source = Path(source)
    destination = Path(destination)
    if not source.is_file():
        raise SystemExit(f"Source not found: {source}")

    image = Image.open(source).convert("RGB")
    rgb = np.asarray(image, dtype=np.float32)
    minimum = rgb.min(axis=2)

    # Only near-white pixels touching the border are background. Interior
    # highlights (the cream camera body, lens shine and yellow marks) stay.
    candidates = minimum >= BACKGROUND_MIN
    labels, _ = ndimage.label(candidates, structure=np.ones((3, 3), dtype=int))
    border_labels = np.unique(
        np.concatenate([labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]])
    )
    border_labels = border_labels[border_labels != 0]
    background = np.isin(labels, border_labels)

    alpha = np.full(minimum.shape, 255.0, dtype=np.float32)
    ramp = np.clip((OPAQUE_MIN - minimum) / (OPAQUE_MIN - BACKGROUND_MIN), 0.0, 1.0)
    alpha[background] = ramp[background] * 255.0

    result = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8))
    bounds = result.getchannel("A").getbbox()
    if bounds is None:
        raise SystemExit("No visible artwork found in the source image")
    result = result.crop(bounds)

    # Preserve the crop's aspect ratio inside a square, unlike a direct resize.
    result.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(
        result,
        ((SIZE - result.width) // 2, (SIZE - result.height) // 2),
    )

    destination.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(destination, "WEBP", quality=92, method=6)
    print(f"{destination}: {bounds} -> {SIZE}x{SIZE} transparent WebP")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    default_source = root / "public" / "bacheca-icon-source.jpg"
    default_destination = root / "public" / "bacheca-icon.webp"
    process(
        sys.argv[1] if len(sys.argv) > 1 else default_source,
        sys.argv[2] if len(sys.argv) > 2 else default_destination,
    )
