"""Download the Apache-2.0 ONNX Model Zoo MobileNetV2 model."""
import hashlib
import os
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODEL_URL = "https://huggingface.co/onnxmodelzoo/mobilenetv2-10/resolve/main/mobilenetv2-10.onnx"
MODEL_SHA256 = "0e7c0aa4bc74650386fa1d2c84705753de7c2bdb21909ada5c59154bb429e092"
LABELS_URL = "https://s3.amazonaws.com/onnx-model-zoo/synset.txt"
model_path = Path(os.getenv("MODEL_PATH", ROOT / "models" / "mobilenetv2-10.onnx"))
labels_path = Path(os.getenv("LABELS_PATH", ROOT / "data" / "imagenet_labels.txt"))


def download(url, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".download")
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "ShareKaro/1.0 model setup"})
        with urllib.request.urlopen(request, timeout=90) as response, temporary.open("wb") as output:
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                output.write(chunk)
        temporary.replace(destination)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def main():
    try:
        if not model_path.exists():
            print("Downloading MobileNetV2 ONNX model (about 14 MB)…")
            download(MODEL_URL, model_path)
        digest = hashlib.sha256(model_path.read_bytes()).hexdigest()
        if digest != MODEL_SHA256:
            model_path.unlink(missing_ok=True)
            raise RuntimeError("Downloaded ONNX model checksum did not match the published checksum.")
        if not labels_path.exists():
            print("Downloading ImageNet class labels…")
            download(LABELS_URL, labels_path)
        count = sum(1 for line in labels_path.read_text(encoding="utf-8").splitlines() if line.strip())
        if count < 1000:
            labels_path.unlink(missing_ok=True)
            raise RuntimeError("Downloaded ImageNet label file has fewer than 1,000 labels.")
        print(f"Image model ready: {model_path}")
    except Exception as error:
        raise SystemExit(f"AI model setup failed: {error}. Search and recommendations still use Node fallbacks when AI is offline.") from error


if __name__ == "__main__":
    main()
