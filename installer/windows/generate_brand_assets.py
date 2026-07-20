#!/usr/bin/env python3
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent
ASSET_DIR = ROOT / "assets"
INK = "#1A201A"
TEAL = "#146B62"
TERRACOTTA = "#C4623A"
GOLD = "#C79A2B"
PAPER = "#FFFDF8"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path("C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf"),
        Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ]
    for candidate in candidates:
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size=size)
    return ImageFont.load_default()


def draw_mark(size: int) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    radius = max(8, size // 8)
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=TEAL)

    margin = size * 0.22
    top = size * 0.25
    bottom = size * 0.76
    center_y = size * 0.56
    width = max(4, size // 13)
    points = [
        (margin, bottom),
        (margin, top),
        (size * 0.5, center_y),
        (size - margin, top),
        (size - margin, bottom),
    ]
    draw.line(points, fill=PAPER, width=width, joint="curve")
    dot = size * 0.055
    draw.ellipse(
        (size * 0.5 - dot, size * 0.17 - dot, size * 0.5 + dot, size * 0.17 + dot),
        fill=GOLD,
    )
    draw.rounded_rectangle(
        (size * 0.69, size * 0.69, size * 0.84, size * 0.78),
        radius=max(2, size // 40),
        fill=TERRACOTTA,
    )
    return image


def generate() -> None:
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    mark = draw_mark(1024)
    mark.save(ASSET_DIR / "maestro-mark.png")
    mark.save(
        ASSET_DIR / "maestro.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    banner = Image.new("RGBA", (760, 220), PAPER)
    banner.paste(mark.resize((164, 164), Image.Resampling.LANCZOS), (28, 28), mark.resize((164, 164), Image.Resampling.LANCZOS))
    draw = ImageDraw.Draw(banner)
    draw.text((222, 48), "MAESTRO", fill=INK, font=font(58, bold=True))
    draw.text((225, 119), "Local Socratic mathematics tutor", fill=TEAL, font=font(24))
    draw.rectangle((225, 163, 488, 169), fill=TERRACOTTA)
    draw.rectangle((496, 163, 572, 169), fill=GOLD)
    banner.save(ASSET_DIR / "maestro-banner.png")


if __name__ == "__main__":
    generate()
