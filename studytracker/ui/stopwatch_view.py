"""Stopwatch tab (SPEC §2.1, §2.2, §3.1).

Mode selection (plain / focus-locked), the big time display, start/stop/reset,
and a live status line. This widget owns NO timer: it refreshes purely from
engine.updated and reads engine.snapshot(). The engine is the single source of
truth (CLAUDE.md).
"""

from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QButtonGroup,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QRadioButton,
    QVBoxLayout,
    QWidget,
)

from ..data.config import Config
from ..data.names import friendly_name
from ..engine.engine import Engine
from ..engine.stopwatch import MODE_FOCUS, MODE_PLAIN
from ..i18n import t, translator
from ..util import format_hms


class StopwatchView(QWidget):
    def __init__(self, engine: Engine, config: Config, parent: QWidget | None = None):
        super().__init__(parent)
        self._engine = engine
        self._config = config
        self._build()
        self._engine.updated.connect(self.refresh)
        translator.language_changed.connect(self.retranslate)
        self.retranslate()
        self.refresh()

    def _build(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 20)
        root.setSpacing(14)

        # -- Mode selection ------------------------------------------------
        mode_row = QHBoxLayout()
        self._rb_plain = QRadioButton()
        self._rb_focus = QRadioButton()
        self._mode_group = QButtonGroup(self)
        self._mode_group.addButton(self._rb_plain)
        self._mode_group.addButton(self._rb_focus)
        self._rb_plain.setChecked(True)
        self._rb_plain.toggled.connect(self._on_mode_changed)
        mode_row.addWidget(self._rb_plain)
        mode_row.addWidget(self._rb_focus)
        mode_row.addStretch(1)
        root.addLayout(mode_row)

        # -- Big time display ---------------------------------------------
        self._time_label = QLabel("0:00:00")
        self._time_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        f = self._time_label.font()
        f.setPointSize(48)
        f.setBold(True)
        self._time_label.setFont(f)
        root.addWidget(self._time_label)

        # -- Status line ---------------------------------------------------
        self._status = QLabel("")
        self._status.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self._status.setWordWrap(True)
        self._status.setStyleSheet("color: #666;")
        root.addWidget(self._status)

        # -- Controls ------------------------------------------------------
        btn_row = QHBoxLayout()
        btn_row.addStretch(1)
        self._btn_start = QPushButton()
        self._btn_stop = QPushButton()
        self._btn_reset = QPushButton()
        for b in (self._btn_start, self._btn_stop, self._btn_reset):
            b.setMinimumWidth(110)
            b.setMinimumHeight(38)
        self._btn_start.clicked.connect(self._engine.start)
        self._btn_stop.clicked.connect(self._engine.stop)
        self._btn_reset.clicked.connect(self._engine.reset)
        btn_row.addWidget(self._btn_start)
        btn_row.addWidget(self._btn_stop)
        btn_row.addWidget(self._btn_reset)
        btn_row.addStretch(1)
        root.addLayout(btn_row)

        root.addStretch(1)

    # -- i18n --------------------------------------------------------------
    def retranslate(self) -> None:
        self._rb_plain.setText(t("mode_plain"))
        self._rb_focus.setText(t("mode_focus"))
        self._rb_plain.setToolTip(t("tip_plain"))
        self._rb_focus.setToolTip(t("tip_focus"))
        self._btn_start.setText(t("btn_start"))
        self._btn_stop.setText(t("btn_stop"))
        self._btn_reset.setText(t("btn_reset"))
        self.refresh()

    # -- events ------------------------------------------------------------
    def _on_mode_changed(self) -> None:
        mode = MODE_PLAIN if self._rb_plain.isChecked() else MODE_FOCUS
        if mode != self._engine.mode:
            self._engine.set_mode(mode)

    # -- refresh -----------------------------------------------------------
    def refresh(self) -> None:
        snap = self._engine.snapshot()

        # Keep the radios in sync with engine (e.g. after set_mode elsewhere).
        self._rb_plain.blockSignals(True)
        self._rb_focus.blockSignals(True)
        self._rb_plain.setChecked(snap.mode == MODE_PLAIN)
        self._rb_focus.setChecked(snap.mode == MODE_FOCUS)
        self._rb_plain.blockSignals(False)
        self._rb_focus.blockSignals(False)

        self._time_label.setText(format_hms(snap.elapsed))

        # Buttons
        self._btn_start.setEnabled(not snap.running)
        self._btn_stop.setEnabled(snap.running)

        # Status line + colour cue (paused/idle), no gamification, just info.
        parts: list[str] = []
        fg = (
            friendly_name(snap.foreground_name, self._config.friendly_names)
            if snap.foreground_name
            else "—"
        )
        parts.append(t("status_fg", app=fg))
        if snap.is_idle:
            parts.append(t("status_idle"))
        if snap.mode == MODE_FOCUS:
            if not snap.running:
                pass
            elif snap.is_paused:
                reason = t("reason_idle") if snap.is_idle else t("reason_nonstudy")
                parts.append(t("status_paused", reason=reason))
            else:
                parts.append(t("status_counting"))
        elif snap.running:
            parts.append(t("status_counting"))

        self._status.setText("   ·   ".join(parts))

        if snap.mode == MODE_FOCUS and snap.is_paused:
            self._time_label.setStyleSheet("color: #b08900;")  # amber = paused
        elif snap.running:
            self._time_label.setStyleSheet("color: #1a7f37;")  # green = counting
        else:
            self._time_label.setStyleSheet("")
