"""Build small WebP alternatives in the Pages artifact, leaving the catalogue intact."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys

from PIL import Image


def make_previews(data, sources, variant, cache):
    path = Path(variant["path"])
    if path.parts[:2] != ("data", "covers") or ".." in path.parts:
        return []
    source = sources / path.relative_to("data")
    if not source.is_file():
        print(f"Missing cover, keeping existing fallbacks: {path}")
        return []
    content = source.read_bytes()
    digest = sha256(content).hexdigest()
    if digest != variant["checksum"]:
        print(f"Checksum mismatch, leaving cover unchanged: {path}")
        return []
    if digest in cache:
        return cache[digest]

    previews = []
    with Image.open(BytesIO(content)) as image:
        if image.size != (variant["width"], variant["height"]) or image.is_animated:
            return []
        for width in (192, 480):
            if width >= image.width:
                continue
            height = max(1, round(image.height * width / image.width))
            resized = image.resize((width, height), Image.Resampling.LANCZOS)
            encoded = BytesIO()
            resized.save(encoded, "WEBP", quality=83, method=4)
            payload = encoded.getvalue()
            if len(payload) >= len(content):
                continue
            target = data / "covers" / "previews" / (sha256(payload).hexdigest() + ".webp")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
            previews.append({"path": "data/" + target.relative_to(data).as_posix(), "width": width})
    cache[digest] = previews
    return previews


def build(data, sources):
    index = data / "podcast-covers.json"
    homepage = data / "homepage.json"
    catalogue = json.loads(index.read_bytes())
    home = json.loads(homepage.read_bytes())
    cache = {}
    records = [entry["variants"] for entry in catalogue["podcasts"]]
    cards = home["top"] + home["anchors"] + [r.get("previewPodcast") for r in home["reviews"]]
    records.extend(card.get("localCoverVariants") for card in cards if card)
    by_source = {}
    for variants in records:
        if not variants:
            continue
        primary = variants[0]
        key = (primary["path"], primary["checksum"])
        if key not in by_source:
            by_source[key] = make_previews(data, sources, primary, cache)
        if by_source[key]:
            primary["previews"] = by_source[key]
    for path, obj in ((index, catalogue), (homepage, home)):
        path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Responsive previews for {sum(bool(v) for v in by_source.values())} cover paths")


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    build(directory, directory)
