"""Minimal in-app internationalization (TR / EN).

Deliberately dependency-free: a plain dict of translations plus a small
Translator QObject. No Qt .ts/.qm tooling (would add build steps), no new
libraries (CLAUDE.md: don't add heavy dependencies).

Usage:
    from .i18n import t, translator
    label.setText(t("btn_start"))
    translator.language_changed.connect(self.retranslate)

UI text is translated; code (identifiers, keys) stays English.
"""

from __future__ import annotations

from PySide6.QtCore import QObject, Signal

# Supported languages: code -> display name (shown natively in the selector).
LANGUAGES: dict[str, str] = {"tr": "Türkçe", "en": "English"}

DEFAULT_LANGUAGE = "tr"

# key -> {lang: text}. Placeholders use str.format named fields, e.g. {app}.
_STRINGS: dict[str, dict[str, str]] = {
    # -- stopwatch view ---------------------------------------------------
    "mode_plain": {"tr": "Düz kronometre", "en": "Plain stopwatch"},
    "mode_focus": {"tr": "Odak-kilitli", "en": "Focus-locked"},
    "tip_plain": {
        "tr": "Duvar saati sayar; hangi uygulamada olduğuna bakmaz.",
        "en": "Counts wall-clock time; ignores which app is in the foreground.",
    },
    "tip_focus": {
        "tr": "Sadece study uygulamaların önplandayken sayar; başka yere geçince "
              "otomatik duraklar.",
        "en": "Counts only while a study app is in the foreground; auto-pauses "
              "when you switch away.",
    },
    "btn_start": {"tr": "Başlat", "en": "Start"},
    "btn_stop": {"tr": "Durdur", "en": "Stop"},
    "btn_reset": {"tr": "Sıfırla", "en": "Reset"},
    "status_fg": {"tr": "Önplan: {app}", "en": "Foreground: {app}"},
    "status_idle": {"tr": "boşta (hareket yok)", "en": "idle (no input)"},
    "status_paused": {"tr": "⏸ duraklatıldı ({reason})", "en": "⏸ paused ({reason})"},
    "reason_idle": {"tr": "boşta", "en": "idle"},
    "reason_nonstudy": {"tr": "study dışı uygulama", "en": "non-study app"},
    "status_counting": {"tr": "● sayıyor", "en": "● counting"},

    # -- whitelist view ---------------------------------------------------
    "whitelist_info": {
        "tr": "Study olarak sayılacak uygulamaları işaretle. İşaretlenenler hem "
              "odak-kilitli kronometreyi hem de günlük study toplamını belirler.",
        "en": "Tick the apps that count as study apps. The ones you tick drive "
              "both the focus-locked stopwatch and the daily study total.",
    },
    "btn_refresh_list": {"tr": "Listeyi yenile", "en": "Refresh list"},
    "btn_add_app": {"tr": "Elle uygulama ekle…", "en": "Add app manually…"},
    "dlg_add_app_title": {"tr": "Uygulama ekle", "en": "Add application"},
    "dlg_add_app_prompt": {
        "tr": "Process adı (ör. Code.exe):",
        "en": "Process name (e.g. Code.exe):",
    },

    # -- daily log view ---------------------------------------------------
    "nav_prev": {"tr": "◀ Önceki gün", "en": "◀ Previous day"},
    "nav_today": {"tr": "Bugün", "en": "Today"},
    "nav_next": {"tr": "Sonraki gün ▶", "en": "Next day ▶"},
    "today_suffix": {"tr": "  (bugün)", "en": "  (today)"},
    "col_app": {"tr": "Uygulama", "en": "App"},
    "col_dur": {"tr": "Süre", "en": "Duration"},
    "col_study": {"tr": "Study?", "en": "Study?"},
    "tag_study": {"tr": "✓ study", "en": "✓ study"},
    "goal_label": {"tr": "Hedef (dk):", "en": "Goal (min):"},
    "btn_save": {"tr": "Kaydet", "en": "Save"},
    "goal_reached": {"tr": "✓ Günlük hedefe ulaşıldı.", "en": "✓ Daily goal reached."},
    "daily_total": {
        "tr": "Study: {study}    (toplam ekran: {total})",
        "en": "Study: {study}    (total screen: {total})",
    },
    "progress_fmt": {
        "tr": "%{pct}  ·  {study} / {goal}",
        "en": "{pct}%  ·  {study} / {goal}",
    },
    "goal_unset": {"tr": "Hedef belirlenmedi", "en": "No goal set"},
    "corr_label": {"tr": "Düzeltme:", "en": "Correction:"},
    "btn_edit_dur": {"tr": "Süreyi düzenle", "en": "Edit duration"},
    "btn_delete": {"tr": "Kaydı sil", "en": "Delete entry"},
    "btn_add_manual": {"tr": "Elle süre ekle…", "en": "Add time manually…"},
    "notes_label": {"tr": "Bugün ne yaptım (notlar):", "en": "What I did today (notes):"},
    "notes_placeholder": {
        "tr": "Serbestçe yaz… (elle kaydedilir)",
        "en": "Write freely… (saved manually)",
    },
    "btn_save_note": {"tr": "Notu kaydet", "en": "Save note"},
    "dlg_correction": {"tr": "Düzeltme", "en": "Correction"},
    "msg_select_row": {"tr": "Önce bir satır seç.", "en": "Select a row first."},
    "dlg_edit_dur": {"tr": "Süreyi düzenle", "en": "Edit duration"},
    "prompt_new_dur": {
        "tr": "{app} için yeni süre (dakika):",
        "en": "New duration for {app} (minutes):",
    },
    "dlg_delete": {"tr": "Kaydı sil", "en": "Delete entry"},
    "confirm_delete": {
        "tr": "{app} kaydını silmek istediğine emin misin?",
        "en": "Are you sure you want to delete the {app} entry?",
    },
    "dlg_add_manual": {"tr": "Elle süre ekle", "en": "Add time manually"},
    "prompt_manual_label": {
        "tr": "Uygulama / etiket (ör. Kitap, Code.exe):",
        "en": "App / label (e.g. Book, Code.exe):",
    },
    "default_manual_label": {"tr": "Kitap", "en": "Book"},
    "prompt_manual_minutes": {
        "tr": "'{label}' için eklenecek süre (dakika):",
        "en": "Minutes to add for '{label}':",
    },
    "dlg_added": {"tr": "Eklendi", "en": "Added"},
    "msg_manual_added": {
        "tr": "Not: Elle eklenen süre, eklediğin etiket whitelist'te ise study "
              "toplamına da girer.",
        "en": "Note: manually added time also counts toward the study total if "
              "its label is whitelisted.",
    },

    # -- history view -----------------------------------------------------
    "range_label": {"tr": "Aralık:", "en": "Range:"},
    "range_7": {"tr": "Son 7 gün", "en": "Last 7 days"},
    "range_14": {"tr": "Son 14 gün", "en": "Last 14 days"},
    "range_30": {"tr": "Son 30 gün", "en": "Last 30 days"},
    "btn_refresh": {"tr": "Yenile", "en": "Refresh"},
    "chart_daily_title": {"tr": "Günlük study süresi", "en": "Daily study time"},
    "axis_hours": {"tr": "saat", "en": "hours"},
    "chart_weekly_title": {"tr": "Haftalık trend", "en": "Weekly trend"},
    "legend_study_hours": {"tr": "Study (saat)", "en": "Study (hours)"},
    "legend_weekly": {"tr": "Haftalık study (saat)", "en": "Weekly study (hours)"},

    # -- settings view ----------------------------------------------------
    "idle_label": {"tr": "Boşta eşiği:", "en": "Idle threshold:"},
    "min_suffix": {"tr": " dk", "en": " min"},
    "autostart_check": {
        "tr": "Windows açılışında otomatik başlat",
        "en": "Start automatically with Windows",
    },
    "startup_label": {"tr": "Başlangıç:", "en": "Startup:"},
    "lang_label": {"tr": "Dil:", "en": "Language:"},
    "settings_hint": {
        "tr": "Boşta eşiği: klavye/fare bu süre boyunca hareketsizse odak-kilitli "
              "kronometre ve pasif takipçi duraklar (düz kronometre etkilenmez).\n\n"
              "Veriler ve ayarlar yalnızca bu bilgisayarda, kullanıcıya özel "
              "app-data klasöründe tutulur. Hesap/senkron yoktur.",
        "en": "Idle threshold: if the keyboard/mouse stay still for this long, the "
              "focus-locked stopwatch and passive tracker pause (the plain "
              "stopwatch is unaffected).\n\n"
              "Data and settings are kept only on this computer, in a per-user "
              "app-data folder. There is no account or sync.",
    },

    # -- main window / tabs ----------------------------------------------
    "tab_stopwatch": {"tr": "Kronometre", "en": "Stopwatch"},
    "tab_apps": {"tr": "Study Uygulamaları", "en": "Study Apps"},
    "tab_daily": {"tr": "Günlük Log", "en": "Daily Log"},
    "tab_history": {"tr": "Geçmiş", "en": "History"},
    "tab_settings": {"tr": "Ayarlar", "en": "Settings"},
    "tray_notify_title": {
        "tr": "StudyTracker arka planda çalışıyor",
        "en": "StudyTracker is running in the background",
    },
    "tray_notify_body": {
        "tr": "Kronometre ve takip devam ediyor. Çıkmak için tepsi menüsünden 'Çıkış'.",
        "en": "The stopwatch and tracking keep running. To quit, use 'Exit' in the "
              "tray menu.",
    },

    # -- tray -------------------------------------------------------------
    "tray_show": {"tr": "Göster", "en": "Show"},
    "tray_hide": {"tr": "Gizle", "en": "Hide"},
    "tray_exit": {"tr": "Çıkış", "en": "Exit"},

    # -- duration units (format_short) ------------------------------------
    "unit_h": {"tr": "sa", "en": "h"},
    "unit_m": {"tr": "dk", "en": "m"},
    "unit_s": {"tr": "sn", "en": "s"},

    # -- mini widget ------------------------------------------------------
    "mini_focus": {"tr": "Odak-kilitli", "en": "Focus-locked"},
    "mini_plain": {"tr": "Düz", "en": "Plain"},
    "mini_tooltip": {
        "tr": "Ana pencereyi geri getirmek için tıkla",
        "en": "Click to bring back the main window",
    },
}


class Translator(QObject):
    #: Emitted with the new language code whenever the language changes.
    language_changed = Signal(str)

    def __init__(self) -> None:
        super().__init__()
        self._lang = DEFAULT_LANGUAGE

    @property
    def language(self) -> str:
        return self._lang

    def set_language(self, lang: str) -> None:
        if lang in LANGUAGES and lang != self._lang:
            self._lang = lang
            self.language_changed.emit(lang)

    def t(self, key: str, **kwargs) -> str:
        entry = _STRINGS.get(key)
        if entry is None:
            return key  # missing key: show the key itself (visible in dev)
        text = entry.get(self._lang) or entry.get(DEFAULT_LANGUAGE) or key
        if kwargs:
            try:
                text = text.format(**kwargs)
            except (KeyError, IndexError, ValueError):
                pass
        return text


# Process-wide singleton.
translator = Translator()


def t(key: str, **kwargs) -> str:
    return translator.t(key, **kwargs)
