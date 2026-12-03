import json
import os
import re
from pathlib import Path

import numpy as np
from flask import Flask, jsonify, request
from flask_cors import CORS
from PIL import Image, ImageOps
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
MODEL_PATH = Path(os.getenv("MODEL_PATH", ROOT / "models" / "mobilenetv2-10.onnx"))
LABELS_PATH = Path(os.getenv("LABELS_PATH", DATA / "imagenet_labels.txt"))
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES
CORS(app, resources={r"/*": {"origins": "*"}})

with (DATA / "imagenet_to_category.json").open(encoding="utf-8") as file:
    CATEGORY_LABELS = json.load(file)
with (DATA / "hinglish_synonyms.json").open(encoding="utf-8") as file:
    SYNONYMS = json.load(file)

LABELS = []
SESSION = None
MODEL_ERROR = None


def load_model():
    """Load ONNX only when a model file is available."""
    global LABELS, SESSION, MODEL_ERROR
    try:
        import onnxruntime as ort

        if not MODEL_PATH.is_file() or not LABELS_PATH.is_file():
            raise FileNotFoundError("Model or ImageNet labels are missing. Run python download_model.py first.")
        LABELS = read_labels(LABELS_PATH)
        SESSION = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])
        MODEL_ERROR = None
    except Exception as error:  # Search remains available if image classification setup fails.
        SESSION = None
        MODEL_ERROR = str(error)


def read_labels(path):
    labels = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        parts = line.split(maxsplit=1)
        labels.append(parts[-1].replace(",", " ").strip())
    if len(labels) < 1000:
        raise ValueError("The ImageNet label file must contain at least 1,000 labels.")
    return labels


def normalise_label(label):
    return re.sub(r"[^a-z0-9 ]", " ", label.lower()).strip()


def category_for(label):
    normalised = normalise_label(label)
    for category, words in CATEGORY_LABELS.items():
        if any(re.search(r"\b" + re.escape(normalise_label(word)) + r"\b", normalised) for word in words):
            return category
    return "others"


def preprocess(image):
    image = ImageOps.exif_transpose(image).convert("RGB")
    width, height = image.size
    scale = 256 / min(width, height)
    resized = image.resize((round(width * scale), round(height * scale)), Image.Resampling.BILINEAR)
    left = (resized.width - 224) // 2
    top = (resized.height - 224) // 2
    cropped = resized.crop((left, top, left + 224, top + 224))
    array = np.asarray(cropped, dtype=np.float32) / 255.0
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    array = (array - mean) / std
    return np.transpose(array, (2, 0, 1))[None, ...]


def classify(image):
    if SESSION is None and MODEL_ERROR is None:
        load_model()
    if SESSION is None:
        return {"label": "unknown", "category": "others", "confidence": 0.0, "fallback": True}
    tensor = preprocess(image)
    input_name = SESSION.get_inputs()[0].name
    output = SESSION.run(None, {input_name: tensor})[0][0]
    probabilities = np.exp(output - np.max(output))
    probabilities = probabilities / max(float(probabilities.sum()), 1e-12)
    index = int(np.argmax(probabilities))
    label = LABELS[index] if index < len(LABELS) else "unknown"
    return {"label": label, "category": category_for(label), "confidence": round(float(probabilities[index]), 4), "fallback": False}


def expanded_terms(query):
    terms = re.findall(r"[\w\u0900-\u097f]+", str(query).lower())
    expanded = list(terms)
    for term in terms:
        expanded.extend(SYNONYMS.get(term, []))
    return " ".join(dict.fromkeys(expanded))


def extract_intent(query):
    text = str(query).lower()
    duration = None
    patterns = [r"(\d+)\s*(?:days?|din|दिन)", r"(\d+)\s*(?:weeks?|hafte|hafta|हफ्ते|हफ़्ते|सप्ताह)"]
    for index, pattern in enumerate(patterns):
        match = re.search(pattern, text)
        if match:
            duration = int(match.group(1)) * (7 if index else 1)
            break
    price_match = re.search(r"(?:under|below|less than|kam|से कम|नीचे)\s*₹?\s*(\d{1,6})|₹\s*(\d{1,6})", text)
    max_price = int(next((value for value in price_match.groups() if value), 0)) if price_match else None
    free = any(word in text for word in ["free", "muft", "मुफ़्त", "मुफ्त"])
    near_me = any(phrase in text for phrase in ["near me", "nearby", "mere paas", "पास में", "आसपास"])
    item = re.sub(r"\b(?:for|chahiye|please|near me|under|below)\b", " ", text)
    return {"item": " ".join(item.split()), "duration_days": duration, "free": free, "max_price": max_price, "near_me": near_me}


def document_text(item):
    values = [item.get("title"), item.get("title_en"), item.get("title_hi"), item.get("description"),
              item.get("category"), item.get("category_en"), item.get("category_hi")]
    return " ".join(str(value) for value in values if value)


def rank_items(query, items):
    if not items:
        return []
    documents = [document_text(item) for item in items]
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), strip_accents="unicode", token_pattern=r"(?u)\b\w+\b")
    matrix = vectorizer.fit_transform(documents + [expanded_terms(query)])
    scores = cosine_similarity(matrix[-1], matrix[:-1]).ravel()
    ranked = sorted(zip(items, scores), key=lambda pair: float(pair[1]), reverse=True)
    return [item for item, score in ranked if float(score) > 0]


@app.get("/health")
def health():
    return jsonify({"status": "ok", "image_model": "ready" if SESSION else "fallback"})


@app.post("/classify-image")
def classify_image():
    upload = request.files.get("image") or request.files.get("file")
    if upload is None:
        return jsonify({"error": "IMAGE_REQUIRED"}), 400
    try:
        image = Image.open(upload.stream)
        if image.width * image.height > 20_000_000:
            return jsonify({"error": "IMAGE_TOO_LARGE"}), 413
        return jsonify(classify(image))
    except Exception:
        return jsonify({"label": "unknown", "category": "others", "confidence": 0.0, "fallback": True})


@app.post("/semantic-search")
def semantic_search():
    body = request.get_json(silent=True) or {}
    query = str(body.get("query", "")).strip()[:200]
    items = body.get("items", [])
    if not query:
        return jsonify({"ids": [], "intent": extract_intent("")})
    try:
        ranked = rank_items(query, items)
        return jsonify({"ids": [item.get("id") for item in ranked[:60]], "intent": extract_intent(query)})
    except ValueError:
        return jsonify({"ids": [], "intent": extract_intent(query), "fallback": True})


@app.post("/recommend")
def recommend():
    body = request.get_json(silent=True) or {}
    items = body.get("items", [])
    history = body.get("history", [])
    borrowed = body.get("borrowed", [])
    if not items:
        return jsonify({"ids": []})
    interests = " ".join([str(value) for value in history] + [document_text(value) for value in borrowed])
    if not interests.strip():
        return jsonify({"ids": [item.get("id") for item in items[:12]]})
    try:
        ranked = rank_items(interests, items)
        return jsonify({"ids": [item.get("id") for item in ranked[:12]]})
    except ValueError:
        return jsonify({"ids": [item.get("id") for item in items[:12]], "fallback": True})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5001")), debug=False)
