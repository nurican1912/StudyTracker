"""Whitelist selector tab (SPEC §3.2).

Lists apps that are currently running / were recently foreground, plus anything
already whitelisted. The user ticks the ones that count as study apps. Selections
are stored as process names in config and drive both the focus-locked stopwatch
and the daily "study total".

Process names are stored raw (e.g. "Code.exe") but shown with a friendly name
(e.g. "VS Code"); unknown apps show their raw exe name.
"""

from __future__ import annotations

import psutil
from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QListWidget,
    QListWidgetItem,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from ..data.config import Config
from ..data.db import Database
from ..data.names import friendly_name
from ..engine.engine import Engine
from ..i18n import t, translator
from ..util import today_str


class WhitelistView(QWidget):
    def __init__(
        self,
        engine: Engine,
        config: Config,
        db: Database,
        parent: QWidget | None = None,
    ):
        super().__init__(parent)
        self._engine = engine
        self._config = config
        self._db = db
        self._build()
        translator.language_changed.connect(self.retranslate)
        self.retranslate()
        self.refresh()

    def _build(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(16, 14, 16, 14)
        root.setSpacing(10)

        self._info = QLabel()
        self._info.setWordWrap(True)
        self._info.setStyleSheet("color: #555;")
        root.addWidget(self._info)

        self._list = QListWidget()
        self._list.itemChanged.connect(self._on_item_changed)
        root.addWidget(self._list, 1)

        btn_row = QHBoxLayout()
        self._btn_refresh = QPushButton()
        self._btn_add = QPushButton()
        self._btn_refresh.clicked.connect(self.refresh)
        self._btn_add.clicked.connect(self._add_manual)
        btn_row.addWidget(self._btn_refresh)
        btn_row.addWidget(self._btn_add)
        btn_row.addStretch(1)
        root.addLayout(btn_row)

    def retranslate(self) -> None:
        self._info.setText(t("whitelist_info"))
        self._btn_refresh.setText(t("btn_refresh_list"))
        self._btn_add.setText(t("btn_add_app"))

    # -- data --------------------------------------------------------------
    def _candidate_apps(self) -> list[str]:
        """Union of: whitelist, recently-foreground apps, today's used apps, and
        currently running processes that have a visible-ish name."""
        names: dict[str, None] = {}

        # Already whitelisted first (so they always appear, even if not running).
        for w in self._config.whitelist:
            names.setdefault(w, None)

        # Recently seen foreground apps (from the passive tracker).
        for a in self._engine.tracker.recent_apps():
            names.setdefault(a, None)

        # Apps that accumulated time today.
        for row in self._db.usage_breakdown(today_str()):
            names.setdefault(row["app_name"], None)

        # A snapshot of running processes (helps first-run when nothing tracked yet).
        try:
            for proc in psutil.process_iter(["name"]):
                nm = proc.info.get("name")
                if nm:
                    names.setdefault(nm, None)
        except Exception:
            pass

        return list(names.keys())

    def refresh(self) -> None:
        selected_before = set(w.lower() for w in self._config.whitelist)
        apps = self._candidate_apps()

        # Sort: whitelisted first, then alphabetical by friendly name.
        def sort_key(name: str):
            fn = friendly_name(name, self._config.friendly_names).lower()
            return (0 if name.lower() in selected_before else 1, fn)

        apps.sort(key=sort_key)

        self._list.blockSignals(True)
        self._list.clear()
        for name in apps:
            fn = friendly_name(name, self._config.friendly_names)
            label = fn if fn.lower() == name.lower() else f"{fn}  ({name})"
            item = QListWidgetItem(label)
            item.setData(Qt.ItemDataRole.UserRole, name)
            item.setFlags(item.flags() | Qt.ItemFlag.ItemIsUserCheckable)
            item.setCheckState(
                Qt.CheckState.Checked
                if name.lower() in selected_before
                else Qt.CheckState.Unchecked
            )
            self._list.addItem(item)
        self._list.blockSignals(False)

    # -- events ------------------------------------------------------------
    def _on_item_changed(self, item: QListWidgetItem) -> None:
        self._save_from_list()

    def _save_from_list(self) -> None:
        checked: list[str] = []
        for i in range(self._list.count()):
            item = self._list.item(i)
            if item.checkState() == Qt.CheckState.Checked:
                checked.append(item.data(Qt.ItemDataRole.UserRole))
        self._config.whitelist = checked

    def _add_manual(self) -> None:
        text, ok = QInputDialog.getText(
            self,
            t("dlg_add_app_title"),
            t("dlg_add_app_prompt"),
        )
        if ok and text.strip():
            name = text.strip()
            wl = self._config.whitelist
            if not any(w.lower() == name.lower() for w in wl):
                wl.append(name)
                self._config.whitelist = wl
            self.refresh()
