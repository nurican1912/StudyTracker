"""Stopwatch logic — the two visible "times" (SPEC §2.1, §2.2).

There is ONE active stopwatch at a time, whose behaviour depends on its mode:

- MODE_PLAIN : manual wall clock. Counts every second while running. Ignores
  which app is foreground AND ignores idle.
- MODE_FOCUS : counts a second only when a whitelisted app is foreground and the
  user is not idle. Otherwise it auto-pauses ("duraklatıldı") and auto-resumes.

The engine owns a single Stopwatch and calls tick() once per second, telling it
whether this second "counts". The stopwatch never runs its own timer — it holds
state only. This keeps the engine as the single source of truth.
"""

from __future__ import annotations

import time

MODE_PLAIN = "plain"
MODE_FOCUS = "focus"


class Stopwatch:
    def __init__(self, mode: str = MODE_PLAIN) -> None:
        self.mode = mode
        self.running = False
        self.elapsed = 0           # counted seconds
        self.counting = True       # focus mode: whether the last tick counted
        self.start_wall: float | None = None  # wall time of first start (for session)

    # -- controls ----------------------------------------------------------
    def start(self) -> None:
        if not self.running:
            self.running = True
            self.counting = True
            if self.start_wall is None:
                self.start_wall = time.time()

    def stop(self) -> None:
        self.running = False
        self.counting = False

    def reset(self) -> None:
        self.running = False
        self.elapsed = 0
        self.counting = True
        self.start_wall = None

    def set_mode(self, mode: str) -> None:
        """Switching mode resets the stopwatch (the two times are distinct)."""
        if mode != self.mode:
            self.mode = mode
            self.reset()

    # -- tick --------------------------------------------------------------
    def tick(self, should_count: bool) -> bool:
        """Advance by one second if applicable.

        should_count is decided by the engine:
          - plain mode: always True.
          - focus mode: whitelisted-foreground AND not idle.
        Returns True if a second was actually counted.
        """
        if not self.running:
            self.counting = False
            return False
        self.counting = should_count
        if should_count:
            self.elapsed += 1
            return True
        return False

    @property
    def is_paused(self) -> bool:
        """Focus mode, running but not currently counting (waiting on focus/idle)."""
        return self.running and not self.counting
