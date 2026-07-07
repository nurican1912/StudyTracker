"""StudyTracker entry point.

Run from source with:  python main.py
(Or use the packaged .exe — see README.md.)
"""

from __future__ import annotations

import sys
from pathlib import Path

# Make the package importable when run as a plain script from the repo root.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from studytracker.app import run  # noqa: E402


if __name__ == "__main__":
    raise SystemExit(run(sys.argv))
