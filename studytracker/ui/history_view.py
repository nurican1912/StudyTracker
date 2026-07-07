"""History / charts tab (SPEC §8), built on QtCharts (ships with PySide6).

Two simple, readable charts fed entirely from app_usage:
  - Daily study hours as a bar chart (last N days).
  - Weekly study-hours trend as a line chart (last M weeks).

No extra data source and no over-plotting — a couple of clear charts is enough.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from PySide6.QtCharts import (
    QBarCategoryAxis,
    QBarSeries,
    QBarSet,
    QChart,
    QChartView,
    QLineSeries,
    QValueAxis,
)
from PySide6.QtCore import Qt
from PySide6.QtGui import QPainter
from PySide6.QtWidgets import (
    QComboBox,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from ..data.config import Config
from ..data.db import Database
from ..i18n import t, translator
from ..util import today_str


class HistoryView(QWidget):
    def __init__(self, config: Config, db: Database, parent: QWidget | None = None):
        super().__init__(parent)
        self._config = config
        self._db = db
        self._days = 14
        self._build()
        translator.language_changed.connect(self.retranslate)
        self.retranslate()
        self.refresh()

    def _build(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(16, 12, 16, 12)
        root.setSpacing(10)

        top = QHBoxLayout()
        self._range_label = QLabel()
        top.addWidget(self._range_label)
        self._range = QComboBox()
        self._range.addItem("", 7)
        self._range.addItem("", 14)
        self._range.addItem("", 30)
        self._range.setCurrentIndex(1)
        self._range.currentIndexChanged.connect(self._on_range_changed)
        top.addWidget(self._range)
        top.addStretch(1)
        self._btn_refresh = QPushButton()
        self._btn_refresh.clicked.connect(self.refresh)
        top.addWidget(self._btn_refresh)
        root.addLayout(top)

        self._daily_chart_view = QChartView()
        self._daily_chart_view.setRenderHint(QPainter.RenderHint.Antialiasing)
        root.addWidget(self._daily_chart_view, 1)

        self._weekly_chart_view = QChartView()
        self._weekly_chart_view.setRenderHint(QPainter.RenderHint.Antialiasing)
        root.addWidget(self._weekly_chart_view, 1)

    def retranslate(self) -> None:
        self._range_label.setText(t("range_label"))
        self._range.blockSignals(True)
        self._range.setItemText(0, t("range_7"))
        self._range.setItemText(1, t("range_14"))
        self._range.setItemText(2, t("range_30"))
        self._range.blockSignals(False)
        self._btn_refresh.setText(t("btn_refresh"))
        self.refresh()

    def _on_range_changed(self) -> None:
        self._days = self._range.currentData()
        self.refresh()

    # -- data --------------------------------------------------------------
    def _recent_dates(self, n: int) -> list[str]:
        today = datetime.strptime(today_str(), "%Y-%m-%d")
        return [
            (today - timedelta(days=i)).strftime("%Y-%m-%d")
            for i in range(n - 1, -1, -1)
        ]

    def refresh(self) -> None:
        self._build_daily_chart()
        self._build_weekly_chart()

    def _build_daily_chart(self) -> None:
        dates = self._recent_dates(self._days)
        whitelist = self._config.whitelist
        hours = [
            round(self._db.study_seconds(d, whitelist) / 3600.0, 2) for d in dates
        ]

        bar_set = QBarSet(t("legend_study_hours"))
        for h in hours:
            bar_set.append(h)
        series = QBarSeries()
        series.append(bar_set)

        chart = QChart()
        chart.addSeries(series)
        chart.setTitle(t("chart_daily_title"))
        chart.legend().setVisible(False)
        chart.setAnimationOptions(QChart.AnimationOption.NoAnimation)

        axis_x = QBarCategoryAxis()
        # Short labels: MM-DD to avoid clutter.
        axis_x.append([d[5:] for d in dates])
        axis_x.setLabelsAngle(-60)
        chart.addAxis(axis_x, Qt.AlignmentFlag.AlignBottom)
        series.attachAxis(axis_x)

        axis_y = QValueAxis()
        axis_y.setTitleText(t("axis_hours"))
        top = max(hours) if hours else 0
        axis_y.setRange(0, max(1.0, round(top + 0.5)))
        chart.addAxis(axis_y, Qt.AlignmentFlag.AlignLeft)
        series.attachAxis(axis_y)

        self._daily_chart_view.setChart(chart)

    def _build_weekly_chart(self) -> None:
        # Aggregate the same daily study seconds into ISO weeks.
        weeks = max(4, self._days // 7 + 4)
        dates = self._recent_dates(weeks * 7)
        whitelist = self._config.whitelist

        buckets: dict[str, float] = {}
        order: list[str] = []
        for d in dates:
            dt = datetime.strptime(d, "%Y-%m-%d")
            iso = dt.isocalendar()
            key = f"{iso.year}-H{iso.week:02d}"
            if key not in buckets:
                buckets[key] = 0.0
                order.append(key)
            buckets[key] += self._db.study_seconds(d, whitelist) / 3600.0

        order = order[-weeks:]
        series = QLineSeries()
        series.setName(t("legend_weekly"))
        for i, key in enumerate(order):
            series.append(i, round(buckets[key], 2))

        chart = QChart()
        chart.addSeries(series)
        chart.setTitle(t("chart_weekly_title"))
        chart.legend().setVisible(False)
        chart.setAnimationOptions(QChart.AnimationOption.NoAnimation)

        axis_x = QBarCategoryAxis()
        axis_x.append([k.split("-")[-1] for k in order])  # e.g. H27
        chart.addAxis(axis_x, Qt.AlignmentFlag.AlignBottom)
        series.attachAxis(axis_x)

        axis_y = QValueAxis()
        axis_y.setTitleText(t("axis_hours"))
        top = max((buckets[k] for k in order), default=0)
        axis_y.setRange(0, max(1.0, round(top + 0.5)))
        chart.addAxis(axis_y, Qt.AlignmentFlag.AlignLeft)
        series.attachAxis(axis_y)

        self._weekly_chart_view.setChart(chart)
