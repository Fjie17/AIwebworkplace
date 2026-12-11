"""Create the server upload ZIP from an explicit safe file list."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT.parent / "pwa-push-test-upload.zip"
FILES = [ROOT / name for name in ("app.py", "send_daily.py", "requirements.txt", "README.md", "ROOT-DEPLOY.md", "PATH-DEPLOY.md")]
FILES += sorted((ROOT / "static").iterdir())
FILES += sorted((ROOT / "deploy").iterdir())

with ZipFile(OUTPUT, "w", ZIP_DEFLATED) as archive:
    for path in FILES:
        if not path.is_file():
            raise RuntimeError(f"Missing required file: {path}")
        archive.write(path, path.relative_to(ROOT).as_posix())

print(f"Created {OUTPUT} with {len(FILES)} files")
