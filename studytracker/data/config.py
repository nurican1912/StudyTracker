"""JSON-backed config stored in the app-data directory.

Holds: whitelist (study apps), idle threshold, mini-widget position, default
daily goal, friendly-name overrides, and the optional autostart flag. Kept as a
plain dict with typed accessors so callers stay readable.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..paths import config_path

DEFAULTS: dict[str, Any] = {
    # Process names (as reported by psutil, e.g. "Code.exe"). Matching is
    # case-insensitive. Starts empty: each user builds their own whitelist.
    "whitelist": [],
    # Minutes of no keyboard/mouse input before the tracker + focus stopwatch
    # pause (SPEC §3.5). Default 5 minutes.
    "idle_threshold_minutes": 5,
    # Remembered mini-widget position; null until first moved.
    "mini_widget_pos": None,
    # Default daily study goal in seconds (used when a day has no explicit goal).
    "default_goal_seconds": 4 * 3600,
    # Extra/override friendly names: {"someapp.exe": "Nice Name"}.
    "friendly_names": {},
    # Start with Windows (SPEC §10 optional). Off by default.
    "autostart": False,
    # UI language: "tr" or "en".
    "language": "tr",
}


class Config:
    def __init__(self, path: Path | None = None) -> None:
        self._path = path or config_path()
        self._data: dict[str, Any] = dict(DEFAULTS)
        self.load()

    # -- persistence -------------------------------------------------------
    def load(self) -> None:
        if self._path.exists():
            try:
                loaded = json.loads(self._path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    # Merge so new default keys appear for old config files.
                    merged = dict(DEFAULTS)
                    merged.update(loaded)
                    self._data = merged
            except (json.JSONDecodeError, OSError):
                # Corrupt config: fall back to defaults rather than crashing.
                self._data = dict(DEFAULTS)
        else:
            self.save()

    def save(self) -> None:
        try:
            self._path.write_text(
                json.dumps(self._data, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        except OSError:
            pass

    # -- generic access ----------------------------------------------------
    def get(self, key: str, default: Any = None) -> Any:
        return self._data.get(key, DEFAULTS.get(key, default))

    def set(self, key: str, value: Any) -> None:
        self._data[key] = value
        self.save()

    # -- typed convenience accessors --------------------------------------
    @property
    def whitelist(self) -> list[str]:
        return list(self._data.get("whitelist", []))

    @whitelist.setter
    def whitelist(self, values: list[str]) -> None:
        # Store de-duplicated, preserving order.
        seen: dict[str, None] = {}
        for v in values:
            seen.setdefault(v, None)
        self.set("whitelist", list(seen.keys()))

    def is_whitelisted(self, process_name: str) -> bool:
        if not process_name:
            return False
        low = process_name.lower()
        return any(w.lower() == low for w in self._data.get("whitelist", []))

    @property
    def idle_threshold_seconds(self) -> int:
        try:
            minutes = float(self._data.get("idle_threshold_minutes", 5))
        except (TypeError, ValueError):
            minutes = 5
        return max(1, int(minutes * 60))

    @property
    def friendly_names(self) -> dict[str, str]:
        raw = self._data.get("friendly_names", {}) or {}
        # Normalise keys to lowercase for lookup.
        return {str(k).lower(): str(v) for k, v in raw.items()}

    @property
    def default_goal_seconds(self) -> int:
        try:
            return max(0, int(self._data.get("default_goal_seconds", 4 * 3600)))
        except (TypeError, ValueError):
            return 4 * 3600
