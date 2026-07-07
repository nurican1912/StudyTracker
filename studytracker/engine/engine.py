"""The Engine — single source of truth, independent of any window.

CLAUDE.md, the most critical rule: the engine lives in the background,
independent of the UI window. Its per-second tick is driven by a QTimer bound to
the application (not to any window), so minimizing, hiding, or sending the window
to the tray does NOT stop it. The UI only ever reads this state; it never keeps
its own counter.

Each tick (1 Hz) the engine:
  1. refreshes idle state,
  2. reads the foreground window,
  3. advances the visible stopwatch (plain = always; focus = only on a
     whitelisted, non-idle foreground),
  4. feeds the always-on passive tracker (unless idle),
  5. accumulates focus-locked "productive seconds" per day (for the future lock),
  6. periodically flushes buffers to SQLite,
  7. emits `updated` so any attached UI can refresh.
"""

from __future__ import annotations

import time

from PySide6.QtCore import Qt, QObject, QTimer, Signal

from ..data.config import Config
from ..data.db import Database
from ..platform_base import PlatformBase
from ..util import today_str
from .idle import IdleMonitor
from .stopwatch import MODE_FOCUS, MODE_PLAIN, Stopwatch
from .tracker import PassiveTracker


class Snapshot:
    """Immutable-ish view of engine state handed to the UI each refresh."""

    __slots__ = (
        "mode",
        "running",
        "is_paused",
        "elapsed",
        "foreground_name",
        "foreground_whitelisted",
        "is_idle",
        "study_seconds_today",
        "productive_seconds_today",
    )

    def __init__(
        self,
        mode: str,
        running: bool,
        is_paused: bool,
        elapsed: int,
        foreground_name: str,
        foreground_whitelisted: bool,
        is_idle: bool,
        study_seconds_today: int,
        productive_seconds_today: int,
    ) -> None:
        self.mode = mode
        self.running = running
        self.is_paused = is_paused
        self.elapsed = elapsed
        self.foreground_name = foreground_name
        self.foreground_whitelisted = foreground_whitelisted
        self.is_idle = is_idle
        self.study_seconds_today = study_seconds_today
        self.productive_seconds_today = productive_seconds_today


class Engine(QObject):
    #: Emitted after every tick and after every control action.
    updated = Signal()

    FLUSH_EVERY = 5  # ticks between SQLite flushes

    def __init__(
        self,
        platform: PlatformBase,
        db: Database,
        config: Config,
        parent: QObject | None = None,
    ) -> None:
        super().__init__(parent)
        self._platform = platform
        self._db = db
        self._config = config

        self._tracker = PassiveTracker(db)
        self._idle = IdleMonitor(platform, config.idle_threshold_seconds)
        self._stopwatch = Stopwatch(MODE_PLAIN)

        # Focus-locked productive seconds buffered before flush (future lock).
        self._pending_productive = 0
        self._productive_date = today_str()

        # Session bookkeeping (start->stop spans).
        self._run_start_elapsed = 0
        self._run_start_wall: float | None = None

        self._tick_count = 0
        self._foreground_name = ""
        self._foreground_whitelisted = False

        # App-level timer: parented to the engine (which lives for the whole app
        # lifetime), NOT to any window. This is what keeps time running when the
        # window is hidden/minimized/in-tray.
        self._timer = QTimer(self)
        self._timer.setInterval(1000)
        self._timer.setTimerType(Qt.TimerType.PreciseTimer)
        self._timer.timeout.connect(self._on_tick)

    # -- lifecycle ---------------------------------------------------------
    def start_engine(self) -> None:
        if not self._timer.isActive():
            self._timer.start()

    def shutdown(self) -> None:
        """Stop ticking and flush everything to disk (called on real exit)."""
        self._timer.stop()
        # Record an in-progress run so no time is silently lost.
        if self._stopwatch.running:
            self.stop()
        self._flush()

    # -- the tick ----------------------------------------------------------
    def _on_tick(self) -> None:
        # Keep idle threshold in sync with config (may change via settings).
        self._idle.set_threshold(self._config.idle_threshold_seconds)
        is_idle = self._idle.update()

        fg = self._platform.get_foreground()
        self._foreground_name = fg.process_name if fg else ""
        self._foreground_whitelisted = (
            bool(fg) and self._config.is_whitelisted(fg.process_name)
        )

        # (1) Plain stopwatch: wall clock — ignores focus AND idle.
        if self._stopwatch.mode == MODE_PLAIN:
            self._stopwatch.tick(True)

        # (2) Passive tracker: always on, but paused while idle (SPEC §3.5).
        if not is_idle and fg is not None:
            self._tracker.add_second(fg.process_name, fg.title)

        # (3) Focus-locked stopwatch: counts only on whitelisted fg + not idle.
        if self._stopwatch.mode == MODE_FOCUS:
            should_count = (not is_idle) and self._foreground_whitelisted
            if self._stopwatch.tick(should_count):
                # Persist productive seconds per day for the future lock.
                self._accumulate_productive()

        self._tick_count += 1
        if self._tick_count % self.FLUSH_EVERY == 0:
            self._flush()

        self.updated.emit()

    def _accumulate_productive(self) -> None:
        day = today_str()
        if day != self._productive_date:
            self._flush_productive()
            self._productive_date = day
        self._pending_productive += 1

    # -- flushing ----------------------------------------------------------
    def _flush_productive(self) -> None:
        if self._pending_productive:
            self._db.add_productive(self._productive_date, self._pending_productive)
            self._pending_productive = 0

    def _flush(self) -> None:
        self._tracker.flush()
        self._flush_productive()

    # -- stopwatch controls (all go through here; UI never mutates state) --
    def set_mode(self, mode: str) -> None:
        if mode not in (MODE_PLAIN, MODE_FOCUS):
            return
        if self._stopwatch.running:
            self.stop()
        self._stopwatch.set_mode(mode)
        self.updated.emit()

    def start(self) -> None:
        self._stopwatch.start()
        self._run_start_elapsed = self._stopwatch.elapsed
        self._run_start_wall = time.time()
        self.updated.emit()

    def stop(self) -> None:
        if not self._stopwatch.running:
            return
        duration = self._stopwatch.elapsed - self._run_start_elapsed
        self._stopwatch.stop()
        if duration > 0 and self._run_start_wall is not None:
            self._db.add_session(
                today_str(),
                self._stopwatch.mode,
                self._run_start_wall,
                time.time(),
                duration,
            )
        self._run_start_wall = None
        self.updated.emit()

    def reset(self) -> None:
        # Stopping first records any un-recorded run so time isn't lost.
        if self._stopwatch.running:
            self.stop()
        self._stopwatch.reset()
        self.updated.emit()

    # -- reads for the UI --------------------------------------------------
    @property
    def mode(self) -> str:
        return self._stopwatch.mode

    @property
    def tracker(self) -> PassiveTracker:
        return self._tracker

    def study_seconds_today(self) -> int:
        """Live study total = whitelisted apps' foreground seconds today,
        including buffered (un-flushed) seconds so the number moves in real time.
        """
        day = today_str()
        base = self._db.study_seconds(day, self._config.whitelist)
        pending = self._tracker.pending_study_seconds(self._config.is_whitelisted)
        return base + pending

    def productive_seconds_today(self) -> int:
        day = today_str()
        return self._db.productive_seconds(day) + (
            self._pending_productive if day == self._productive_date else 0
        )

    def snapshot(self) -> Snapshot:
        return Snapshot(
            mode=self._stopwatch.mode,
            running=self._stopwatch.running,
            is_paused=self._stopwatch.is_paused,
            elapsed=self._stopwatch.elapsed,
            foreground_name=self._foreground_name,
            foreground_whitelisted=self._foreground_whitelisted,
            is_idle=self._idle.is_idle,
            study_seconds_today=self.study_seconds_today(),
            productive_seconds_today=self.productive_seconds_today(),
        )
