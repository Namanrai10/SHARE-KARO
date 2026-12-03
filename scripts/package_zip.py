"""Create a clean source ZIP without local secrets, dependencies, or model files."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "sharekaro.zip"
ARCHIVE_ROOT = "sharekaro"
EXCLUDED_DIRS = {".git", "node_modules", "dist", ".venv", "venv", "__pycache__", ".pytest_cache"}
EXCLUDED_NAMES = {"sharekaro.zip", ".DS_Store", "Thumbs.db"}


def should_skip(path: Path) -> bool:
    relative = path.relative_to(ROOT)
    if any(part in EXCLUDED_DIRS for part in relative.parts):
        return True
    if path.name in EXCLUDED_NAMES or path.suffix.lower() in {".onnx", ".pyc", ".log"}:
        return True
    if path.name == ".env" or (path.name.startswith(".env.") and path.name != ".env.example"):
        return True
    return False


def main() -> None:
    files = sorted(path for path in ROOT.rglob("*") if path.is_file() and not should_skip(path))
    with ZipFile(OUTPUT, "w", compression=ZIP_DEFLATED, compresslevel=8) as archive:
        for path in files:
            archive.write(path, Path(ARCHIVE_ROOT) / path.relative_to(ROOT))
    print(f"Created {OUTPUT} ({len(files)} files, {OUTPUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
