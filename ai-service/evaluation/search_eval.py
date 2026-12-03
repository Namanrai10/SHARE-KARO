"""Measure semantic search precision@5 on 15 small, explainable queries."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import rank_items

queries = json.loads((ROOT / "evaluation" / "test_queries.json").read_text(encoding="utf-8"))
items = [
    {"id": index + 1, "title": title, "description": description, "category": category}
    for index, (title, description, category) in enumerate([
        ("Scientific calculator", "Casio calculator", "electronics"), ("Laptop stand", "desk equipment", "electronics"),
        ("Engineering mathematics book", "study textbook", "books"), ("Hindi novels", "story books", "books"),
        ("Badminton racket", "sports racket", "sports"), ("Football", "size five soccer ball", "sports"),
        ("Soldering iron kit", "tools for electronics repair", "tools"), ("Cordless power drill", "hand tool", "tools"),
        ("Notebook and pen set", "paper stationery", "stationery"), ("Technical drawing set", "geometry instruments", "stationery"),
        ("Pressure cooker", "kitchen cooking pot", "kitchen"), ("Mixing bowl", "kitchen cooking equipment", "kitchen"),
        ("Microscope lab kit", "laboratory microscope", "lab-equipment"), ("Arduino starter kit", "electronics lab board", "lab-equipment"),
        ("Camera tripod", "photography stand", "others"), ("Camping tent", "outdoor camping gear", "others"),
    ])
]
scores = []
for query in queries:
    results = rank_items(query["query"], items)[:5]
    hits = sum(item["category"] == query["category"] for item in results)
    scores.append(hits / max(len(results), 1))
print(f"precision@5: {sum(scores) / len(scores):.3f} across {len(queries)} queries")
