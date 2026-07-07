"""Resolve the per-user, per-machine app-data directory.

CLAUDE.md: config and database must live in a user-specific app-data location
(%APPDATA% / QStandardPaths), NOT in the project folder, so a downloaded copy
starts with a clean, empty notebook.
"""

from __future__ import annotations

import os
from pathlib import Path

_APP_DIR: Path | None = None


def app_data_dir() -> Path:
    """Return (and lazily create) the StudyTracker app-data directory.

    Uses Qt's QStandardPaths when available (so it matches the platform's
    conventions), falling back to %APPDATA% and finally the home directory.
    """
    global _APP_DIR
    if _APP_DIR is not None:
        return _APP_DIR

    base: str | None = None
    try:
        from PySide6.QtCore import QStandardPaths

        base = QStandardPaths.writableLocation(
            QStandardPaths.StandardLocation.AppDataLocation
        )
    except Exception:
        base = None

    if not base:
        appdata = os.environ.get("APPDATA")
        if appdata:
            base = os.path.join(appdata, "StudyTracker")
        else:
            base = os.path.join(os.path.expanduser("~"), ".studytracker")

    path = Path(base)
    path.mkdir(parents=True, exist_ok=True)
    _APP_DIR = path
    return path


def db_path() -> Path:
    return app_data_dir() / "studytracker.db"


def config_path() -> Path:
    return app_data_dir() / "config.json"


def lock_path() -> Path:
    return app_data_dir() / "studytracker.lock"
