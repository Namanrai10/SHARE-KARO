"""Evaluate image category accuracy on a local folder of labeled images."""
import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import classify

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("image_dir", type=Path, help="Folders named after category slugs, with labeled images inside")
args = parser.parse_args()
correct = 0
total = 0
for category_dir in args.image_dir.iterdir():
    if not category_dir.is_dir():
        continue
    for path in category_dir.iterdir():
        if path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        with Image.open(path) as image:
            prediction = classify(image)
        correct += prediction["category"] == category_dir.name
        total += 1
print(f"image category accuracy: {correct}/{total} ({correct / max(total, 1):.3f}); add about 30 labeled images for a small viva sample")
