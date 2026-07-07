"""System tray integration (SPEC §3.4).

Closing the main window (X) does NOT quit — it hides to the tray and the engine
keeps running. Real quit is only via the tray menu's "Çıkış". The tray also
offers Show/Hide.
"""

from __future__ import annotations

from PySide6.QtCore import Signal
from PySide6.QtGui import QAction, QIcon
from PySide6.QtWidgets import QMenu, QSystemTrayIcon, QWidget

from ..i18n import t, translator
from .icon import app_icon


class Tray(QSystemTrayIcon):
    show_requested = Signal()
    hide_requested = Signal()
    quit_requested = Signal()

    def __init__(self, parent: QWidget | None = None):
        super().__init__(app_icon(), parent)
        self.setToolTip("StudyTracker")

        menu = QMenu()
        self._act_show = QAction(menu)
        self._act_hide = QAction(menu)
        self._act_quit = QAction(menu)
        self._act_show.triggered.connect(self.show_requested.emit)
        self._act_hide.triggered.connect(self.hide_requested.emit)
        self._act_quit.triggered.connect(self.quit_requested.emit)
        menu.addAction(self._act_show)
        menu.addAction(self._act_hide)
        menu.addSeparator()
        menu.addAction(self._act_quit)
        self.setContextMenu(menu)

        self.activated.connect(self._on_activated)
        translator.language_changed.connect(self.retranslate)
        self.retranslate()

    def retranslate(self) -> None:
        self._act_show.setText(t("tray_show"))
        self._act_hide.setText(t("tray_hide"))
        self._act_quit.setText(t("tray_exit"))

    def _on_activated(self, reason: QSystemTrayIcon.ActivationReason) -> None:
        # Left-click / double-click toggles the window to the front.
        if reason in (
            QSystemTrayIcon.ActivationReason.Trigger,
            QSystemTrayIcon.ActivationReason.DoubleClick,
        ):
            self.show_requested.emit()

    def notify(self, title: str, message: str) -> None:
        """Silent, minimal balloon (no spam — used sparingly)."""
        try:
            self.showMessage(title, message, app_icon(), 3000)
        except Exception:
            pass
