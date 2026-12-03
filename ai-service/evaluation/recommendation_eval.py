"""Small content-based recommendation precision check with held-out interests."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import rank_items

catalog = [
    {"id": 1, "title": "Scientific calculator", "description": "Casio calculator", "category": "electronics"},
    {"id": 2, "title": "Laptop charger", "description": "USB C power adapter", "category": "electronics"},
    {"id": 3, "title": "Engineering mathematics book", "description": "study textbook", "category": "books"},
    {"id": 4, "title": "Hindi novel", "description": "fiction book", "category": "books"},
    {"id": 5, "title": "Badminton racket", "description": "sports gear", "category": "sports"},
    {"id": 6, "title": "Football", "description": "soccer ball sports", "category": "sports"},
    {"id": 7, "title": "Soldering iron", "description": "electronics tools", "category": "tools"},
    {"id": 8, "title": "Cordless drill", "description": "power tool", "category": "tools"},
]
cases = [("calculator circuit lab", "electronics"), ("novel reading book", "books"), ("football racket game", "sports"), ("drill and solder tool", "tools")]
precision = []
for interest, target in cases:
    top = rank_items(interest, catalog)[:5]
    precision.append(sum(item["category"] == target for item in top) / max(len(top), 1))
print(f"recommendation precision@5: {sum(precision) / len(precision):.3f} across {len(cases)} profiles")
