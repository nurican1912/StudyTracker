"""Idle detection wrapper (SPEC §3.5).

Reads idle seconds from the platform layer and compares against a configurable
threshold. When idle, the engine pauses BOTH the passive tracker and the
focus-locked stopwatch (but not the plain stopwatch — that is a manual wall
clock and keeps counting).
"""

from __future__ import annotations

from ..platform_base import PlatformBase


class IdleMonitor:
    def __init__(self, platform: PlatformBase, threshold_seconds: int) -> None:
        self._platform = platform
        self._threshold = max(1, int(threshold_seconds))
        self._idle = False

    def set_threshold(self, threshold_seconds: int) -> None:
        self._threshold = max(1, int(threshold_seconds))

    @property
    def threshold(self) -> int:
        return self._threshold

    @property
    def is_idle(self) -> bool:
        return self._idle

    def update(self) -> bool:
        """Refresh idle state from the platform; return True if currently idle."""
        idle_seconds = self._platform.get_idle_seconds()
        self._idle = idle_seconds >= self._threshold
        return self._idle
