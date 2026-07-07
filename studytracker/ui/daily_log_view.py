"""Daily log tab (SPEC §5, §6, §7, §9).

For a selected day (default today) it shows:
  - the study total (whitelisted apps' foreground time) + goal progress bar,
  - a per-app breakdown, marking study vs non-study apps (honest but separated),
  - the free-text "what did I do today" note,
  - a goal editor,
  - manual correction (edit/delete a row, or add manual time).

Only "today" refreshes live from engine.updated; past days are static until the
user navigates.
"""

from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QAbstractItemView,
    QHBoxLayout,
    QHeaderView,
    QInputDialog,
    QLabel,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QSpinBox,
    QTableWidget,
    QTableWidgetItem,
    QTextEdit,
    QVBoxLayout,
    QWidget,
)

from ..data.config import Config
from ..data.db import Database
from ..data.names import friendly_name
from ..engine.engine import Engine
from ..i18n import t, translator
from ..util import format_hms, format_short, today_str


class DailyLogView(QWidget):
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
        self._date = today_str()
        self._note_dirty = False
        self._build()
        self._engine.updated.connect(self._on_engine_update)
        translator.language_changed.connect(self.retranslate)
        self.retranslate()
        self.refresh()

    # -- build -------------------------------------------------------------
    def _build(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(16, 12, 16, 12)
        root.setSpacing(10)

        # Date navigator
        nav = QHBoxLayout()
        self._btn_prev = QPushButton()
        self._btn_today = QPushButton()
        self._btn_next = QPushButton()
        self._date_label = QLabel()
        self._date_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        df = self._date_label.font()
        df.setBold(True)
        self._date_label.setFont(df)
        self._btn_prev.clicked.connect(lambda: self._shift_day(-1))
        self._btn_next.clicked.connect(lambda: self._shift_day(1))
        self._btn_today.clicked.connect(self._go_today)
        nav.addWidget(self._btn_prev)
        nav.addStretch(1)
        nav.addWidget(self._date_label)
        nav.addStretch(1)
        nav.addWidget(self._btn_today)
        nav.addWidget(self._btn_next)
        root.addLayout(nav)

        # Study total + goal progress
        self._total_label = QLabel()
        tf = self._total_label.font()
        tf.setPointSize(16)
        tf.setBold(True)
        self._total_label.setFont(tf)
        root.addWidget(self._total_label)

        goal_row = QHBoxLayout()
        self._progress = QProgressBar()
        self._progress.setTextVisible(True)
        goal_row.addWidget(self._progress, 1)
        self._goal_caption = QLabel()
        goal_row.addWidget(self._goal_caption)
        self._goal_spin = QSpinBox()
        self._goal_spin.setRange(0, 24 * 60)
        self._goal_spin.setSingleStep(15)
        self._btn_set_goal = QPushButton()
        self._btn_set_goal.clicked.connect(self._save_goal)
        goal_row.addWidget(self._goal_spin)
        goal_row.addWidget(self._btn_set_goal)
        root.addLayout(goal_row)

        self._goal_hint = QLabel("")
        self._goal_hint.setStyleSheet("color: #1a7f37;")
        root.addWidget(self._goal_hint)

        # Per-app breakdown table
        self._table = QTableWidget(0, 3)
        self._table.horizontalHeader().setSectionResizeMode(
            0, QHeaderView.ResizeMode.Stretch
        )
        self._table.horizontalHeader().setSectionResizeMode(
            1, QHeaderView.ResizeMode.ResizeToContents
        )
        self._table.horizontalHeader().setSectionResizeMode(
            2, QHeaderView.ResizeMode.ResizeToContents
        )
        self._table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self._table.setSelectionBehavior(
            QAbstractItemView.SelectionBehavior.SelectRows
        )
        self._table.verticalHeader().setVisible(False)
        root.addWidget(self._table, 1)

        # Manual correction (SPEC §9)
        corr = QHBoxLayout()
        self._corr_label = QLabel()
        corr.addWidget(self._corr_label)
        self._btn_edit = QPushButton()
        self._btn_delete = QPushButton()
        self._btn_add = QPushButton()
        self._btn_edit.clicked.connect(self._edit_selected)
        self._btn_delete.clicked.connect(self._delete_selected)
        self._btn_add.clicked.connect(self._add_manual)
        corr.addWidget(self._btn_edit)
        corr.addWidget(self._btn_delete)
        corr.addWidget(self._btn_add)
        corr.addStretch(1)
        root.addLayout(corr)

        # Notes
        self._notes_label = QLabel()
        root.addWidget(self._notes_label)
        self._notes = QTextEdit()
        self._notes.setMaximumHeight(90)
        self._notes.textChanged.connect(self._on_note_changed)
        root.addWidget(self._notes)
        note_row = QHBoxLayout()
        note_row.addStretch(1)
        self._btn_save_note = QPushButton()
        self._btn_save_note.clicked.connect(self._save_note)
        note_row.addWidget(self._btn_save_note)
        root.addLayout(note_row)

    # -- i18n --------------------------------------------------------------
    def retranslate(self) -> None:
        self._btn_prev.setText(t("nav_prev"))
        self._btn_today.setText(t("nav_today"))
        self._btn_next.setText(t("nav_next"))
        self._table.setHorizontalHeaderLabels(
            [t("col_app"), t("col_dur"), t("col_study")]
        )
        self._goal_caption.setText(t("goal_label"))
        self._btn_set_goal.setText(t("btn_save"))
        self._corr_label.setText(t("corr_label"))
        self._btn_edit.setText(t("btn_edit_dur"))
        self._btn_delete.setText(t("btn_delete"))
        self._btn_add.setText(t("btn_add_manual"))
        self._notes_label.setText(t("notes_label"))
        self._notes.setPlaceholderText(t("notes_placeholder"))
        self._btn_save_note.setText(t("btn_save_note"))
        self.refresh()

    # -- helpers -----------------------------------------------------------
    @property
    def _is_today(self) -> bool:
        return self._date == today_str()

    def _shift_day(self, delta: int) -> None:
        from datetime import datetime, timedelta

        d = datetime.strptime(self._date, "%Y-%m-%d") + timedelta(days=delta)
        new = d.strftime("%Y-%m-%d")
        if new > today_str():
            return  # no future days
        self._flush_note_if_dirty()
        self._date = new
        self.refresh()

    def _go_today(self) -> None:
        self._flush_note_if_dirty()
        self._date = today_str()
        self.refresh()

    def _goal_seconds(self) -> int:
        g = self._db.get_goal(self._date)
        return g if g is not None else self._config.default_goal_seconds

    # -- refresh -----------------------------------------------------------
    def _on_engine_update(self) -> None:
        # Live-refresh only when viewing today (avoids clobbering while editing past).
        if self._is_today:
            self._refresh_dynamic()

    def refresh(self) -> None:
        self._date_label.setText(
            self._date + (t("today_suffix") if self._is_today else "")
        )
        # Goal spin
        self._goal_spin.blockSignals(True)
        self._goal_spin.setValue(self._goal_seconds() // 60)
        self._goal_spin.blockSignals(False)
        # Note
        self._notes.blockSignals(True)
        self._notes.setPlainText(self._db.get_note(self._date))
        self._notes.blockSignals(False)
        self._note_dirty = False
        self._refresh_dynamic()

    def _refresh_dynamic(self) -> None:
        study = (
            self._engine.study_seconds_today()
            if self._is_today
            else self._db.study_seconds(self._date, self._config.whitelist)
        )
        total = self._db.total_seconds(self._date)
        if self._is_today:
            total = self._db.total_seconds(self._date) + self._pending_total()

        self._total_label.setText(
            t("daily_total", study=format_hms(study), total=format_short(total))
        )

        goal = self._goal_seconds()
        self._progress.setMaximum(max(1, goal))
        self._progress.setValue(min(study, goal) if goal else 0)
        if goal:
            pct = int(100 * study / goal)
            self._progress.setFormat(
                t(
                    "progress_fmt",
                    pct=min(pct, 100),
                    study=format_short(study),
                    goal=format_short(goal),
                )
            )
            self._goal_hint.setText(t("goal_reached") if study >= goal else "")
        else:
            self._progress.setFormat(t("goal_unset"))
            self._goal_hint.setText("")

        self._fill_table()

    def _pending_total(self) -> int:
        tracker = self._engine.tracker
        return sum(tracker.pending_seconds(a) for a in tracker.recent_apps())

    def _fill_table(self) -> None:
        rows = self._db.usage_breakdown(self._date)
        data: dict[str, int] = {r["app_name"]: int(r["seconds"]) for r in rows}
        if self._is_today:
            tracker = self._engine.tracker
            for app in tracker.recent_apps():
                pend = tracker.pending_seconds(app)
                if pend:
                    data[app] = data.get(app, 0) + pend

        items = sorted(data.items(), key=lambda kv: kv[1], reverse=True)
        self._table.setRowCount(len(items))
        for i, (app, sec) in enumerate(items):
            fn = friendly_name(app, self._config.friendly_names)
            name_item = QTableWidgetItem(
                fn if fn.lower() == app.lower() else f"{fn} ({app})"
            )
            name_item.setData(Qt.ItemDataRole.UserRole, app)
            dur_item = QTableWidgetItem(format_hms(sec))
            is_study = self._config.is_whitelisted(app)
            study_item = QTableWidgetItem(t("tag_study") if is_study else "—")
            if is_study:
                for it in (name_item, dur_item, study_item):
                    it.setForeground(Qt.GlobalColor.darkGreen)
            self._table.setItem(i, 0, name_item)
            self._table.setItem(i, 1, dur_item)
            self._table.setItem(i, 2, study_item)

    # -- selection helper --------------------------------------------------
    def _selected_app(self) -> str | None:
        row = self._table.currentRow()
        if row < 0:
            return None
        item = self._table.item(row, 0)
        return item.data(Qt.ItemDataRole.UserRole) if item else None

    # -- goal / note -------------------------------------------------------
    def _save_goal(self) -> None:
        self._db.set_goal(self._date, self._goal_spin.value() * 60)
        self._refresh_dynamic()

    def _on_note_changed(self) -> None:
        self._note_dirty = True

    def _save_note(self) -> None:
        self._db.set_note(self._date, self._notes.toPlainText())
        self._note_dirty = False

    def _flush_note_if_dirty(self) -> None:
        if self._note_dirty:
            self._db.set_note(self._date, self._notes.toPlainText())
            self._note_dirty = False

    # -- manual correction -------------------------------------------------
    def _edit_selected(self) -> None:
        app = self._selected_app()
        if not app:
            QMessageBox.information(self, t("dlg_correction"), t("msg_select_row"))
            return
        current = 0
        for r in self._db.usage_breakdown(self._date):
            if r["app_name"] == app:
                current = int(r["seconds"])
                break
        minutes, ok = QInputDialog.getInt(
            self,
            t("dlg_edit_dur"),
            t("prompt_new_dur", app=friendly_name(app, self._config.friendly_names)),
            value=current // 60,
            minValue=0,
            maxValue=24 * 60,
        )
        if ok:
            self._db.set_app_usage(self._date, app, minutes * 60)
            self._refresh_dynamic()

    def _delete_selected(self) -> None:
        app = self._selected_app()
        if not app:
            QMessageBox.information(self, t("dlg_correction"), t("msg_select_row"))
            return
        if (
            QMessageBox.question(
                self,
                t("dlg_delete"),
                t(
                    "confirm_delete",
                    app=friendly_name(app, self._config.friendly_names),
                ),
            )
            == QMessageBox.StandardButton.Yes
        ):
            self._db.delete_app_usage(self._date, app)
            self._refresh_dynamic()

    def _add_manual(self) -> None:
        name, ok = QInputDialog.getText(
            self,
            t("dlg_add_manual"),
            t("prompt_manual_label"),
            text=t("default_manual_label"),
        )
        if not (ok and name.strip()):
            return
        minutes, ok2 = QInputDialog.getInt(
            self,
            t("dlg_add_manual"),
            t("prompt_manual_minutes", label=name.strip()),
            value=60,
            minValue=1,
            maxValue=24 * 60,
        )
        if ok2:
            self._db.add_manual_time(self._date, name.strip(), minutes * 60)
            QMessageBox.information(self, t("dlg_added"), t("msg_manual_added"))
            self._refresh_dynamic()
