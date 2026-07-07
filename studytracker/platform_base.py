"""Abstract platform interface (SPEC §4, CLAUDE.md platform abstraction).

Reading the foreground window and the idle time is the only OS-specific part of
the app. It sits behind this single interface so a future macOS port changes one
file. Only Windows is implemented in the MVP (see platform_win.py).
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ForegroundInfo:
    process_name: str  # e.g. "Code.exe" (as reported by the OS/psutil)
    title: str         # window title — stored for the FUTURE, never filtered on
    pid: int


class PlatformBase:
    def get_foreground(self) -> ForegroundInfo | None:
        """Return info about the current foreground window, or None."""
        raise NotImplementedError

    def get_idle_seconds(self) -> float:
        """Seconds since the last keyboard/mouse input. 0 if unknown."""
        raise NotImplementedError

    # -- optional platform integrations (no-op by default) ----------------
    def set_autostart(self, enabled: bool, exe_path: str | None = None) -> bool:
        """Enable/disable start-with-OS. Returns True on success."""
        return False

    def is_autostart(self) -> bool:
        return False


class NullPlatform(PlatformBase):
    """Fallback used on non-Windows dev machines so the app still launches."""

    def get_foreground(self) -> ForegroundInfo | None:
        return None

    def get_idle_seconds(self) -> float:
        return 0.0
