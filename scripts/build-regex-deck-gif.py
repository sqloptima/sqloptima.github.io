from pathlib import Path
from PIL import Image, ImageEnhance
import numpy as np

root = Path(r"public/images/blog/regex-in-sqlserver-2025")
full_dir = root / "slides-full"
crop_dir = root / "slides"
out_gif = root / "deck-tour.gif"

TOP_CROP = 100
BOTTOM_CROP = 40
FRAME_MS = 5000
OUT_WIDTH = 960
SKIP_NAMES = {"slide-02.png"}


def light_warm(image: Image.Image) -> Image.Image:
    """Keep saturation; lift toward light cream / soft green."""
    rgb = image.convert("RGB")
    rgb = ImageEnhance.Brightness(rgb).enhance(1.05)
    arr = np.asarray(rgb).astype(np.float32)
    wash = np.array([252, 248, 232], dtype=np.float32)  # light yellow
    green = np.array([236, 245, 220], dtype=np.float32)  # light green
    tint = wash * 0.65 + green * 0.35
    # Very light blend so colors stay vivid
    arr = np.clip(arr * 0.92 + tint * 0.08, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


source_dir = full_dir if any(full_dir.glob("slide-*.png")) else crop_dir
files = sorted(source_dir.glob("slide-*.png"))
if not files:
    raise SystemExit("No slide PNGs found")

crop_dir.mkdir(parents=True, exist_ok=True)
if source_dir.resolve() != full_dir.resolve():
    full_dir.mkdir(parents=True, exist_ok=True)
    for path in files:
        target = full_dir / path.name
        if not target.exists():
            target.write_bytes(path.read_bytes())
    files = sorted(full_dir.glob("slide-*.png"))

last_name = files[-1].name
gif_files = [path for path in files if path.name not in SKIP_NAMES and path.name != last_name]

frames = []
for path in files:
    image = Image.open(path).convert("RGBA")
    width, height = image.size
    cropped = light_warm(image.crop((0, TOP_CROP, width, height - BOTTOM_CROP))).convert("RGBA")
    cropped.save(crop_dir / path.name)

    if path not in gif_files:
        continue

    resized = cropped.resize(
        (OUT_WIDTH, round(OUT_WIDTH * cropped.height / cropped.width)),
        Image.Resampling.LANCZOS,
    )
    canvas = Image.new("RGBA", resized.size, (252, 248, 232, 255))
    canvas.alpha_composite(resized)
    frames.append(canvas.convert("P", palette=Image.ADAPTIVE, colors=128))

frames[0].save(
    out_gif,
    save_all=True,
    append_images=frames[1:],
    duration=FRAME_MS,
    loop=0,
    optimize=True,
    disposal=2,
)
print(
    f"cropped/warmed {len(files)} slides; "
    f"gif frames={[path.name for path in gif_files]}; "
    f"wrote {out_gif} ({out_gif.stat().st_size} bytes) @ {FRAME_MS}ms"
)
