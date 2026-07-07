"""Enforcement module — intentionally a no-op placeholder.

CLAUDE.md (gelecek sınırı #2): leave an empty enforcement/ module for a future
"lock" feature (block certain sites/apps until X productive hours are reached).
NOTHING here runs in the MVP. The productive-seconds value it will one day read
is already persisted per day by the engine (see engine.py / db.add_productive).

Do not implement blocking, process killing, hosts-file editing, etc. here.
"""

from __future__ import annotations


class NoopEnforcement:
    """Placeholder so wiring code has a stable symbol to import if desired.

    Every method is a deliberate no-op. Kept minimal on purpose.
    """

    def evaluate(self, productive_seconds_today: int) -> None:  # pragma: no cover
        # Future: decide whether a lock should be active. MVP: do nothing.
        return None
