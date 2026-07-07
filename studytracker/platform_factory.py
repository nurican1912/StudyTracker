"""Select the right platform implementation for the current OS."""

from __future__ import annotations

import sys

from .platform_base import NullPlatform, PlatformBase


def get_platform() -> PlatformBase:
    if sys.platform.startswith("win"):
        try:
            from .platform_win import WinPlatform

            return WinPlatform()
        except Exception:
            # If pywin32 is missing/broken, degrade gracefully instead of dying.
            return NullPlatform()
    # macOS/Linux are out of scope for the MVP (CLAUDE.md). Return a no-op so
    # the UI can still be developed elsewhere.
    return NullPlatform()
