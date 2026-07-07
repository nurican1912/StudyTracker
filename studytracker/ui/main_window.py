"""Main window: assembles the tabbed UI and coordinates tray + mini widget.

The window is just a view onto the engine. Closing it (X) or minimizing hides it
to the tray and pops the mini widget; the engine never stops. Real exit happens
only through the tray's "Çıkış".
"""

from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtGui import QCloseEvent
from PySide6.QtWidgets import QMainWindow, QTabWidget, QWidget

from ..data.config import Config
from ..data.db import Database
from ..engine.engine import Engine
from ..i18n import t, translator
from ..platform_base import PlatformBase
from .daily_log_view import DailyLogView
from .history_view import HistoryView
from .icon import app_icon
from .mini_widget import MiniWidget
from .settings_view import SettingsView
from .stopwatch_view import StopwatchView
from .tray import Tray
from .whitelist_view import WhitelistView


class MainWindow(QMainWindow):
    def __init__(
        self,
        engine: Engine,
        config: Config,
        db: Database,
        platform: PlatformBase,
    ):
        super().__init__()
        self._engine = engine
        self._config = config
        self._db = db
        self._platform = platform
        self._really_quit = False

        self.setWindowTitle("StudyTracker")
        self.setWindowIcon(app_icon())
        self.resize(680, 640)

        self._build_tabs()
        translator.language_changed.connect(self.retranslate)

        # Tray
        self._tray = Tray(self)
        self._tray.show()
        self._tray.show_requested.connect(self.show_from_tray)
        self._tray.hide_requested.connect(self.hide_to_tray)
        self._tray.quit_requested.connect(self.request_quit)

        # Mini widget (hidden until we go to tray/minimize)
        self._mini = MiniWidget(engine, config)
        self._mini.clicked.connect(self.show_from_tray)

    def _build_tabs(self) -> None:
        tabs = QTabWidget()
        self._stopwatch_view = StopwatchView(self._engine, self._config)
        self._whitelist_view = WhitelistView(self._engine, self._config, self._db)
        self._daily_view = DailyLogView(self._engine, self._config, self._db)
        self._history_view = HistoryView(self._config, self._db)
        self._settings_view = SettingsView(self._config, self._platform)

        tabs.addTab(self._stopwatch_view, "")
        tabs.addTab(self._whitelist_view, "")
        tabs.addTab(self._daily_view, "")
        tabs.addTab(self._history_view, "")
        tabs.addTab(self._settings_view, "")
        tabs.currentChanged.connect(self._on_tab_changed)
        self._tabs = tabs
        self.setCentralWidget(tabs)
        self._retranslate_tabs()

    def _retranslate_tabs(self) -> None:
        for i, key in enumerate(
            ("tab_stopwatch", "tab_apps", "tab_daily", "tab_history", "tab_settings")
        ):
            self._tabs.setTabText(i, t(key))

    def retranslate(self) -> None:
        self._retranslate_tabs()

    def _on_tab_changed(self, index: int) -> None:
        w = self._tabs.widget(index)
        # Refresh views that are static (don't auto-tick) when shown.
        if w is self._history_view:
            self._history_view.refresh()
        elif w is self._whitelist_view:
            self._whitelist_view.refresh()
        elif w is self._daily_view:
            self._daily_view.refresh()

    # -- tray / mini coordination -----------------------------------------
    def hide_to_tray(self) -> None:
        self.hide()
        self._mini.show()
        self._mini.raise_()

    def show_from_tray(self) -> None:
        self._mini.hide()
        self.showNormal()
        self.raise_()
        self.activateWindow()

    def request_quit(self) -> None:
        self._really_quit = True
        # Let the application layer perform the ordered shutdown.
        from PySide6.QtWidgets import QApplication

        app = QApplication.instance()
        if app is not None:
            app.quit()

    # -- window events -----------------------------------------------------
    def closeEvent(self, event: QCloseEvent) -> None:  # noqa: N802
        if self._really_quit:
            event.accept()
            return
        # X pressed: hide to tray instead of quitting (SPEC §3.4).
        event.ignore()
        self.hide_to_tray()
        # Gentle one-time hint the app is still alive in the tray.
        self._tray.notify(t("tray_notify_title"), t("tray_notify_body"))

    def changeEvent(self, event) -> None:  # noqa: N802
        # Minimizing also drops to tray + mini widget.
        if event.type() == event.Type.WindowStateChange:
            if self.windowState() & Qt.WindowState.WindowMinimized:
                # Defer so the minimize animation doesn't fight hide().
                self.hide_to_tray()
        super().changeEvent(event)

    # -- exposed for app shutdown -----------------------------------------
    def close_mini(self) -> None:
        self._mini.close()
