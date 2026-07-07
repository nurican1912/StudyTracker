"""SQLite persistence layer (SPEC §5).

Tables
------
app_usage(date, app_name, seconds)      -- passive tracker upsert; per-app breakdown
title_usage(date, app_name, title, sec) -- window titles stored for the FUTURE only
sessions(id, date, mode, start_ts, end_ts, duration)  -- stopwatch sessions
daily_notes(date, text)                 -- free-text "what did I do today"
daily_goal(date, target_seconds)        -- per-day study goal
productive_time(date, seconds)          -- focus-locked productive seconds per day
                                           (the number the FUTURE lock will read)

Study total for a day = sum of app_usage.seconds where app_name is whitelisted.
That filtering lives in the query layer (see study_seconds / usage_breakdown),
the tracker itself is whitelist-agnostic.
"""

from __future__ import annotations

import sqlite3
import threading
import time
from pathlib import Path
from typing import Iterable

from ..paths import db_path

SCHEMA = """
CREATE TABLE IF NOT EXISTS app_usage (
    date      TEXT NOT NULL,
    app_name  TEXT NOT NULL,
    seconds   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, app_name)
);

CREATE TABLE IF NOT EXISTS title_usage (
    date      TEXT NOT NULL,
    app_name  TEXT NOT NULL,
    title     TEXT NOT NULL,
    seconds   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, app_name, title)
);

CREATE TABLE IF NOT EXISTS sessions (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    date      TEXT NOT NULL,
    mode      TEXT NOT NULL,
    start_ts  REAL,
    end_ts    REAL,
    duration  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily_notes (
    date TEXT PRIMARY KEY,
    text TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS daily_goal (
    date           TEXT PRIMARY KEY,
    target_seconds INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS productive_time (
    date    TEXT PRIMARY KEY,
    seconds INTEGER NOT NULL DEFAULT 0
);
"""


class Database:
    """Thin SQLite wrapper. All writes go through a single connection guarded
    by a lock, since the engine (QTimer on the GUI thread) and UI both touch it.
    """

    def __init__(self, path: Path | None = None) -> None:
        self._path = path or db_path()
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(
            str(self._path), check_same_thread=False, isolation_level=None
        )
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA foreign_keys=ON")
        with self._lock:
            self._conn.executescript(SCHEMA)

    def close(self) -> None:
        with self._lock:
            try:
                self._conn.close()
            except sqlite3.Error:
                pass

    # -- passive tracker writes -------------------------------------------
    def add_app_usage(self, date: str, increments: dict[str, int]) -> None:
        """Upsert per-app foreground seconds for a day (batched flush)."""
        if not increments:
            return
        with self._lock:
            self._conn.executemany(
                """INSERT INTO app_usage(date, app_name, seconds)
                   VALUES(?,?,?)
                   ON CONFLICT(date, app_name)
                   DO UPDATE SET seconds = seconds + excluded.seconds""",
                [(date, app, sec) for app, sec in increments.items() if sec],
            )

    def add_title_usage(self, date: str, increments: dict[tuple[str, str], int]) -> None:
        """Store per-title seconds. Kept for a FUTURE feature; never filtered on
        in the MVP (CLAUDE.md gelecek sınırı #3)."""
        if not increments:
            return
        rows = [
            (date, app, title, sec)
            for (app, title), sec in increments.items()
            if sec and title
        ]
        if not rows:
            return
        with self._lock:
            self._conn.executemany(
                """INSERT INTO title_usage(date, app_name, title, seconds)
                   VALUES(?,?,?,?)
                   ON CONFLICT(date, app_name, title)
                   DO UPDATE SET seconds = seconds + excluded.seconds""",
                rows,
            )

    def add_productive(self, date: str, seconds: int) -> None:
        """Accumulate focus-locked productive seconds for a day (future lock)."""
        if not seconds:
            return
        with self._lock:
            self._conn.execute(
                """INSERT INTO productive_time(date, seconds)
                   VALUES(?,?)
                   ON CONFLICT(date)
                   DO UPDATE SET seconds = seconds + excluded.seconds""",
                (date, seconds),
            )

    def productive_seconds(self, date: str) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT seconds FROM productive_time WHERE date=?", (date,)
            ).fetchone()
        return int(row["seconds"]) if row else 0

    # -- sessions ----------------------------------------------------------
    def add_session(
        self, date: str, mode: str, start_ts: float, end_ts: float, duration: int
    ) -> int:
        with self._lock:
            cur = self._conn.execute(
                """INSERT INTO sessions(date, mode, start_ts, end_ts, duration)
                   VALUES(?,?,?,?,?)""",
                (date, mode, start_ts, end_ts, int(duration)),
            )
            return int(cur.lastrowid)

    def sessions_for(self, date: str) -> list[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(
                "SELECT * FROM sessions WHERE date=? ORDER BY start_ts", (date,)
            ).fetchall()

    # -- usage queries -----------------------------------------------------
    def usage_breakdown(self, date: str) -> list[sqlite3.Row]:
        """All apps used on a day, descending by seconds."""
        with self._lock:
            return self._conn.execute(
                """SELECT app_name, seconds FROM app_usage
                   WHERE date=? AND seconds > 0
                   ORDER BY seconds DESC""",
                (date,),
            ).fetchall()

    def study_seconds(self, date: str, whitelist: Iterable[str]) -> int:
        """Study total = sum of whitelisted apps' foreground seconds that day."""
        wl = [w.lower() for w in whitelist]
        if not wl:
            return 0
        placeholders = ",".join("?" * len(wl))
        with self._lock:
            row = self._conn.execute(
                f"""SELECT COALESCE(SUM(seconds),0) AS total FROM app_usage
                    WHERE date=? AND LOWER(app_name) IN ({placeholders})""",
                (date, *wl),
            ).fetchone()
        return int(row["total"]) if row else 0

    def total_seconds(self, date: str) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT COALESCE(SUM(seconds),0) AS total FROM app_usage WHERE date=?",
                (date,),
            ).fetchone()
        return int(row["total"]) if row else 0

    def dates_with_data(self) -> list[str]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT DISTINCT date FROM app_usage ORDER BY date DESC"
            ).fetchall()
        return [r["date"] for r in rows]

    def study_seconds_range(
        self, dates: list[str], whitelist: Iterable[str]
    ) -> dict[str, int]:
        """Per-day study seconds for a list of dates (for the history chart)."""
        return {d: self.study_seconds(d, whitelist) for d in dates}

    # -- manual correction (SPEC §9) --------------------------------------
    def set_app_usage(self, date: str, app_name: str, seconds: int) -> None:
        """Overwrite (not increment) an app's seconds for a day; delete if 0."""
        with self._lock:
            if seconds <= 0:
                self._conn.execute(
                    "DELETE FROM app_usage WHERE date=? AND app_name=?",
                    (date, app_name),
                )
            else:
                self._conn.execute(
                    """INSERT INTO app_usage(date, app_name, seconds)
                       VALUES(?,?,?)
                       ON CONFLICT(date, app_name)
                       DO UPDATE SET seconds = excluded.seconds""",
                    (date, app_name, int(seconds)),
                )

    def delete_app_usage(self, date: str, app_name: str) -> None:
        with self._lock:
            self._conn.execute(
                "DELETE FROM app_usage WHERE date=? AND app_name=?", (date, app_name)
            )

    def add_manual_time(self, date: str, app_name: str, seconds: int) -> None:
        """Add manual time (e.g. 'studied 1h from a book') to an app bucket."""
        self.add_app_usage(date, {app_name: int(seconds)})

    # -- notes & goals -----------------------------------------------------
    def get_note(self, date: str) -> str:
        with self._lock:
            row = self._conn.execute(
                "SELECT text FROM daily_notes WHERE date=?", (date,)
            ).fetchone()
        return row["text"] if row else ""

    def set_note(self, date: str, text: str) -> None:
        with self._lock:
            self._conn.execute(
                """INSERT INTO daily_notes(date, text) VALUES(?,?)
                   ON CONFLICT(date) DO UPDATE SET text = excluded.text""",
                (date, text),
            )

    def get_goal(self, date: str) -> int | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT target_seconds FROM daily_goal WHERE date=?", (date,)
            ).fetchone()
        return int(row["target_seconds"]) if row else None

    def set_goal(self, date: str, target_seconds: int) -> None:
        with self._lock:
            self._conn.execute(
                """INSERT INTO daily_goal(date, target_seconds) VALUES(?,?)
                   ON CONFLICT(date) DO UPDATE SET target_seconds = excluded.target_seconds""",
                (date, int(target_seconds)),
            )
