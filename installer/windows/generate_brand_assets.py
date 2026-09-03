#!/usr/bin/env python3
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent
ASSET_DIR = ROOT / "assets"
INK = "#17211D"
FOREST = "#0D5C4C"
MUTED = "#65716B"
PAPER = "#FAF8F2"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path("C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf"),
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
    inset = size * 0.04
    radius = max(8, size // 5)
    draw.rounded_rectangle(
        (inset, inset, size - inset - 1, size - inset - 1),
        radius=radius,
        fill=FOREST,
    )

    margin = size * 0.255
    top = size * 0.285
    bottom = size * 0.73
    center_y = size * 0.555
    width = max(4, int(size * 0.078))
    points = [
        (margin, bottom),
        (margin, top),
        (size * 0.5, center_y),
        (size - margin, top),
        (size - margin, bottom),
    ]
    draw.line(points, fill=PAPER, width=width, joint="curve")
    endpoint_radius = width / 2
    for x, y in (points[0], points[-1]):
        draw.ellipse(
            (x - endpoint_radius, y - endpoint_radius, x + endpoint_radius, y + endpoint_radius),
            fill=PAPER,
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
    small_mark = mark.resize((132, 132), Image.Resampling.LANCZOS)
    banner.paste(small_mark, (34, 44), small_mark)
    draw = ImageDraw.Draw(banner)
    draw.text((198, 55), "MAESTRO", fill=INK, font=font(54, bold=True))
    draw.text((201, 124), "Local Socratic mathematics tutor", fill=MUTED, font=font(22))
    banner.save(ASSET_DIR / "maestro-banner.png")


if __name__ == "__main__":
    generate()
