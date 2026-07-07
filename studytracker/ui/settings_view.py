"""Settings tab: language (TR/EN), idle threshold (SPEC §3.5) and optional
autostart (SPEC §10)."""

from __future__ import annotations

from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QFormLayout,
    QLabel,
    QSpinBox,
    QVBoxLayout,
    QWidget,
)

from ..data.config import Config
from ..i18n import LANGUAGES, t, translator
from ..platform_base import PlatformBase


class SettingsView(QWidget):
    def __init__(self, config: Config, platform: PlatformBase, parent: QWidget | None = None):
        super().__init__(parent)
        self._config = config
        self._platform = platform
        self._build()
        translator.language_changed.connect(self.retranslate)
        self.retranslate()

    def _build(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(20, 18, 20, 18)
        root.setSpacing(14)

        self._form = QFormLayout()
        self._form.setSpacing(12)

        # Language selector
        self._lang_combo = QComboBox()
        for code, name in LANGUAGES.items():
            self._lang_combo.addItem(name, code)
        current = str(self._config.get("language", "tr"))
        idx = self._lang_combo.findData(current)
        if idx >= 0:
            self._lang_combo.setCurrentIndex(idx)
        self._lang_combo.currentIndexChanged.connect(self._change_language)
        self._lang_label = QLabel()
        self._form.addRow(self._lang_label, self._lang_combo)

        self._idle_spin = QSpinBox()
        self._idle_spin.setRange(1, 120)
        self._idle_spin.setValue(int(self._config.get("idle_threshold_minutes", 5)))
        self._idle_spin.valueChanged.connect(self._save_idle)
        self._idle_label = QLabel()
        self._form.addRow(self._idle_label, self._idle_spin)

        self._autostart = QCheckBox()
        self._autostart.setChecked(
            bool(self._config.get("autostart", False)) or self._platform.is_autostart()
        )
        self._autostart.toggled.connect(self._toggle_autostart)
        self._startup_label = QLabel()
        self._form.addRow(self._startup_label, self._autostart)

        root.addLayout(self._form)

        self._hint = QLabel()
        self._hint.setWordWrap(True)
        self._hint.setStyleSheet("color: #666;")
        root.addWidget(self._hint)
        root.addStretch(1)

    # -- i18n --------------------------------------------------------------
    def retranslate(self) -> None:
        self._lang_label.setText(t("lang_label"))
        self._idle_label.setText(t("idle_label"))
        self._idle_spin.setSuffix(t("min_suffix"))
        self._startup_label.setText(t("startup_label"))
        self._autostart.setText(t("autostart_check"))
        self._hint.setText(t("settings_hint"))

    # -- handlers ----------------------------------------------------------
    def _change_language(self) -> None:
        code = self._lang_combo.currentData()
        if code:
            self._config.set("language", code)
            translator.set_language(code)  # triggers live retranslate everywhere

    def _save_idle(self, value: int) -> None:
        self._config.set("idle_threshold_minutes", value)

    def _toggle_autostart(self, checked: bool) -> None:
        ok = self._platform.set_autostart(checked)
        self._config.set("autostart", bool(checked and ok) if ok else checked)
