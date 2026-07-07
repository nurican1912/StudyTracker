"""Application composition root: wires engine, data, platform and UI together.

Order matters:
  1. QApplication (so QStandardPaths / QtNetwork work),
  2. single-instance guard,
  3. config + db in the per-user app-data dir (clean on first run),
  4. platform + engine (the background single source of truth),
  5. main window + tray + mini widget,
  6. start the engine's app-level tick.
"""

from __future__ import annotations

import sys

from PySide6.QtWidgets import QApplication, QMessageBox

from . import __version__
from .data.config import Config
from .data.db import Database
from .engine.engine import Engine
from .paths import app_data_dir
from .platform_factory import get_platform
from .single_instance import SingleInstance
from .ui.icon import app_icon
from .ui.main_window import MainWindow


def run(argv: list[str] | None = None) -> int:
    argv = argv if argv is not None else sys.argv

    app = QApplication(argv)
    # NB: deliberately do NOT set an organization name. On Windows,
    # QStandardPaths.AppDataLocation is "%APPDATA%/<org>/<app>" when an org is
    # set, which would double up to StudyTracker\StudyTracker. With no org it is
    # simply "%APPDATA%/StudyTracker".
    app.setApplicationName("StudyTracker")
    app.setApplicationDisplayName("StudyTracker")
    app.setApplicationVersion(__version__)
    app.setWindowIcon(app_icon())
    # Hiding the window to the tray must NOT quit the app.
    app.setQuitOnLastWindowClosed(False)

    # --- single instance ---------------------------------------------------
    guard = SingleInstance()
    if not guard.try_acquire():
        # Another copy is already running; it has been asked to surface.
        return 0

    # --- storage (per-user, clean on first run) ---------------------------
    app_data_dir()  # ensure it exists
    config = Config()
    db = Database()

    # Apply the saved UI language before any widget is built.
    from .i18n import translator

    translator.set_language(str(config.get("language", "tr")))

    # --- engine (background) ----------------------------------------------
    platform = get_platform()
    engine = Engine(platform, db, config)

    # --- UI ----------------------------------------------------------------
    window = MainWindow(engine, config, db, platform)
    guard.activated.connect(window.show_from_tray)
    window.show()

    # --- start ticking -----------------------------------------------------
    engine.start_engine()

    # --- ordered shutdown --------------------------------------------------
    def _shutdown() -> None:
        engine.shutdown()
        window.close_mini()
        db.close()

    app.aboutToQuit.connect(_shutdown)

    return app.exec()
