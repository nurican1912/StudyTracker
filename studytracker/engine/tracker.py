"""Passive foreground tracker (SPEC §2.3, §5).

Always-on while the engine runs and INDEPENDENT of whichever stopwatch mode is
shown: it accumulates "which app was foreground for how many seconds" per day.
The daily log and per-app breakdown are fed from here. Whitelist filtering
happens later at query time, not here — this tracker records everything.

Window titles are also accumulated (title_usage) purely to lay groundwork for a
future feature; the MVP never filters on them (CLAUDE.md gelecek sınırı #3).

Seconds are buffered in memory and flushed to SQLite in batches to keep the
1 Hz tick cheap.
"""

from __future__ import annotations

from collections import OrderedDict, defaultdict

from ..data.db import Database
from ..util import today_str


class PassiveTracker:
    #: How many recently-seen foreground apps to remember for the whitelist UI.
    RECENT_LIMIT = 60

    def __init__(self, db: Database) -> None:
        self._db = db
        self._date = today_str()
        self._pending_apps: dict[str, int] = defaultdict(int)
        self._pending_titles: dict[tuple[str, str], int] = defaultdict(int)
        # Ordered set of recently-seen foreground process names (most recent last).
        self._recent: "OrderedDict[str, None]" = OrderedDict()

    # -- accumulation ------------------------------------------------------
    def add_second(self, process_name: str, title: str) -> None:
        """Credit one second of foreground time to an app (and its title)."""
        if not process_name:
            return
        day = today_str()
        if day != self._date:
            # Day rolled over at midnight — persist yesterday, start fresh.
            self.flush()
            self._date = day

        self._pending_apps[process_name] += 1
        if title:
            self._pending_titles[(process_name, title)] += 1

        # Track recency for the whitelist selector.
        if process_name in self._recent:
            self._recent.move_to_end(process_name)
        else:
            self._recent[process_name] = None
            while len(self._recent) > self.RECENT_LIMIT:
                self._recent.popitem(last=False)

    # -- persistence -------------------------------------------------------
    def flush(self) -> None:
        """Write buffered seconds to the database and clear the buffers."""
        if self._pending_apps:
            self._db.add_app_usage(self._date, dict(self._pending_apps))
            self._pending_apps.clear()
        if self._pending_titles:
            self._db.add_title_usage(self._date, dict(self._pending_titles))
            self._pending_titles.clear()

    # -- read helpers ------------------------------------------------------
    def recent_apps(self) -> list[str]:
        """Recently-seen foreground apps, most recent first."""
        return list(reversed(self._recent.keys()))

    def pending_seconds(self, process_name: str) -> int:
        """Un-flushed seconds for an app today (so the UI can show live totals)."""
        return self._pending_apps.get(process_name, 0)

    def pending_study_seconds(self, is_whitelisted) -> int:
        """Sum of un-flushed seconds for apps that pass is_whitelisted()."""
        return sum(
            sec for app, sec in self._pending_apps.items() if is_whitelisted(app)
        )

    @property
    def date(self) -> str:
        return self._date
