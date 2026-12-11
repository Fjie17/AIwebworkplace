"""Regenerate the bundled PWA icons. Requires Pillow."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / "static"


def make(size: int) -> None:
    image = Image.new("RGB", (size, size), "#285ad0")
    draw = ImageDraw.Draw(image)
    pad = round(size * 0.18)
    draw.rounded_rectangle((pad, pad, size - pad, size - pad), radius=size * 0.13, fill="#ffffff")
    font_path = next(
        (path for path in (
            Path("C:/Windows/Fonts/arialbd.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ) if path.exists()),
        None,
    )
    font = ImageFont.truetype(str(font_path), round(size * 0.40)) if font_path else ImageFont.load_default()
    draw.text((size / 2, size / 2), "W", fill="#285ad0", font=font, anchor="mm")
    image.save(OUT / f"icon-{size}.png", optimize=True)


if __name__ == "__main__":
    for dimension in (192, 512):
        make(dimension)
