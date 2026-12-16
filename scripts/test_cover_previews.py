"""Regression tests for the deployment-only cover derivatives."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image

from build_cover_previews import build


class CoverPreviews(unittest.TestCase):
    def test_identity_size_fallback_and_reuse(self):
        with TemporaryDirectory() as temp:
            data = Path(temp) / "data"
            covers = data / "covers"
            covers.mkdir(parents=True)
            entries = []
            for name in ("first", "second", "changed", "tiny", "missing"):
                size = (96, 48) if name == "tiny" else (1400, 700)
                image = Image.new("RGBA", size, (55, 5, 65, 160))
                path = covers / (name + ".png")
                image.save(path)
                checksum = sha256(path.read_bytes()).hexdigest()
                if name == "changed":
                    checksum = "0" * 64
                if name == "missing":
                    path.unlink()
                entries.append({"podcastId": name, "variants": [{
                    "path": "data/covers/" + path.name, "checksum": checksum,
                    "width": size[0], "height": size[1],
                }]})
            index = data / "podcast-covers.json"
            home = data / "homepage.json"
            index.write_text(json.dumps({"podcasts": entries}))
            card = {"localCoverVariants": entries[0]["variants"]}
            home.write_text(json.dumps({"top": [card], "anchors": [], "reviews": [{"previewPodcast": card}]}))
            build(data, data)
            output = json.loads(index.read_bytes())["podcasts"]
            previews = output[0]["variants"][0]["previews"]
            self.assertEqual([p["width"] for p in previews], [192, 480])
            self.assertEqual(output[1]["variants"][0]["previews"], previews)
            self.assertEqual(len(list((covers / "previews").glob("*.webp"))), 2)
            for item in output[:2]:
                item["variants"][0].pop("previews")
            self.assertEqual(output, entries)
            preview = json.loads(home.read_bytes())
            for item in (preview["top"][0], preview["reviews"][0]["previewPodcast"]):
                self.assertEqual(item["localCoverVariants"][0]["previews"], previews)
            for p in previews:
                path = Path(temp) / p["path"]
                self.assertEqual(path.stem, sha256(path.read_bytes()).hexdigest())
                with Image.open(path) as image:
                    self.assertEqual(image.format, "WEBP")
                    self.assertEqual(image.size, (p["width"], p["width"] // 2))
                    self.assertIn("A", image.getbands())


if __name__ == "__main__":
    unittest.main()
