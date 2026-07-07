"""Frameless, always-on-top mini widget (SPEC §3.3).

Small, draggable, stays in a corner. Appears when the main window is minimized /
sent to tray; shows the active stopwatch value and mode. Clicking it restores the
main window. Its position is remembered in config.

Like every UI piece it reads engine.snapshot() and keeps no timer of its own.
"""

from __future__ import annotations

from PySide6.QtCore import QPoint, Qt, Signal
from PySide6.QtGui import QMouseEvent
from PySide6.QtWidgets import QLabel, QVBoxLayout, QWidget

from ..data.config import Config
from ..engine.engine import Engine
from ..engine.stopwatch import MODE_FOCUS
from ..i18n import t, translator
from ..util import format_hms


class MiniWidget(QWidget):
    #: Emitted when the user clicks the widget (without dragging).
    clicked = Signal()

    def __init__(self, engine: Engine, config: Config):
        super().__init__(None)
        self._engine = engine
        self._config = config
        self._drag_offset: QPoint | None = None
        self._moved = False

        self.setWindowFlags(
            Qt.WindowType.FramelessWindowHint
            | Qt.WindowType.WindowStaysOnTopHint
            | Qt.WindowType.Tool
        )
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setFixedSize(170, 64)

        self._build()
        self._restore_position()
        self._engine.updated.connect(self.refresh)
        translator.language_changed.connect(self._retranslate)
        self._retranslate()
        self.refresh()

    def _retranslate(self) -> None:
        self.setToolTip(t("mini_tooltip"))
        self.refresh()

    def _build(self) -> None:
        self._frame = QWidget(self)
        self._frame.setObjectName("miniFrame")
        self._frame.setGeometry(0, 0, self.width(), self.height())
        self._frame.setStyleSheet(
            "#miniFrame { background: rgba(30,34,42,235); border-radius: 12px; }"
        )
        lay = QVBoxLayout(self._frame)
        lay.setContentsMargins(12, 8, 12, 8)
        lay.setSpacing(0)

        self._time = QLabel("0:00:00")
        self._time.setAlignment(Qt.AlignmentFlag.AlignCenter)
        tf = self._time.font()
        tf.setPointSize(18)
        tf.setBold(True)
        self._time.setFont(tf)
        self._time.setStyleSheet("color: white;")

        self._mode = QLabel("")
        self._mode.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self._mode.setStyleSheet("color: #b9c2d0; font-size: 10px;")

        lay.addWidget(self._time)
        lay.addWidget(self._mode)
        # Tooltip is set in _retranslate().

    # -- position persistence ---------------------------------------------
    def _restore_position(self) -> None:
        pos = self._config.get("mini_widget_pos")
        if isinstance(pos, list) and len(pos) == 2:
            self.move(int(pos[0]), int(pos[1]))
        else:
            # Default: bottom-right-ish of the primary screen.
            screen = self.screen() or self.parent()
            try:
                geo = self.screen().availableGeometry()
                self.move(geo.right() - self.width() - 24, geo.bottom() - self.height() - 40)
            except Exception:
                self.move(200, 200)

    def _save_position(self) -> None:
        self._config.set("mini_widget_pos", [self.x(), self.y()])

    # -- refresh -----------------------------------------------------------
    def refresh(self) -> None:
        if not self.isVisible():
            return
        snap = self._engine.snapshot()
        self._time.setText(format_hms(snap.elapsed))
        mode_txt = t("mini_focus") if snap.mode == MODE_FOCUS else t("mini_plain")
        if snap.mode == MODE_FOCUS and snap.is_paused and snap.running:
            mode_txt += " · ⏸"
        elif snap.running:
            mode_txt += " · ●"
        self._mode.setText(mode_txt)

        if snap.mode == MODE_FOCUS and snap.is_paused and snap.running:
            self._time.setStyleSheet("color: #ffcc55;")
        elif snap.running:
            self._time.setStyleSheet("color: #7ee787;")
        else:
            self._time.setStyleSheet("color: white;")

    # -- drag + click ------------------------------------------------------
    def mousePressEvent(self, event: QMouseEvent) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self._drag_offset = event.globalPosition().toPoint() - self.pos()
            self._moved = False
            event.accept()

    def mouseMoveEvent(self, event: QMouseEvent) -> None:
        if self._drag_offset is not None:
            new_pos = event.globalPosition().toPoint() - self._drag_offset
            if (new_pos - self.pos()).manhattanLength() > 2:
                self._moved = True
            self.move(new_pos)
            event.accept()

    def mouseReleaseEvent(self, event: QMouseEvent) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            if self._drag_offset is not None and self._moved:
                self._save_position()
            elif not self._moved:
                self.clicked.emit()
            self._drag_offset = None
            event.accept()

    def showEvent(self, event) -> None:  # noqa: N802 (Qt override)
        super().showEvent(event)
        self.refresh()
