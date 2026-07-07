"""Small pure helpers shared across engine and UI. No Qt/Windows deps here."""

from __future__ import annotations

from datetime import date, datetime


def today_str() -> str:
    """Local calendar date as 'YYYY-MM-DD'. Used as the day key everywhere."""
    return datetime.now().strftime("%Y-%m-%d")


def date_str(d: date) -> str:
    return d.strftime("%Y-%m-%d")


def format_hms(seconds: int) -> str:
    """Format a duration as H:MM:SS (hours not zero-padded)."""
    seconds = int(max(0, seconds))
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}"


def format_short(seconds: int) -> str:
    """Human friendly, e.g. '3sa 12dk'/'3h 12m' depending on UI language."""
    # Lazy import to keep this module low-level and avoid import cycles.
    from .i18n import t

    seconds = int(max(0, seconds))
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    if h:
        return f"{h}{t('unit_h')} {m}{t('unit_m')}"
    if m:
        return f"{m}{t('unit_m')}"
    return f"{s}{t('unit_s')}"
