<img src="src-tauri/icons/app-icon.svg" alt="" width="96" height="96">

# StudyTracker

A simple, **fully local** study-tracking desktop app for Windows. A stopwatch
(plain and focus-locked), an always-on passive usage tracker, a daily log with
notes, a daily goal, history charts, a corner mini-widget and a system-tray icon.

It's a **helper, not a warden**: it never nags you, blocks you, or manufactures
guilt. No account, no server, no sync — your data stays only on your computer.

> 🇹🇷 Türkçe için: **[README.tr.md](README.tr.md)**
> (The app UI itself is available in both English and Turkish — switch from the
> Settings tab.)

![StudyTracker — Daily Log](docs/screenshot.png)

---

## Features

- **Plain stopwatch** — manual start/stop/reset, counts wall-clock time.
- **Focus-locked stopwatch** — counts only while one of *your* study apps is in
  the foreground; auto-pauses when you switch to something else (e.g. Steam) and
  resumes when you come back.
- **Passive tracking (background)** — continuously records how long each app was
  in the foreground; the daily log is fed from this, independent of the shown
  stopwatch.
- **Idle detection** — if the keyboard/mouse stay still for a configurable time,
  tracking and the focus-locked stopwatch pause, so the log doesn't lie.
- **Daily log** — today's study total + a per-app breakdown (study vs non-study
  shown separately, honest but distinguished), a free-text note field, and a
  daily goal with a progress bar.
- **History / charts** — daily study time (bar) and a weekly trend (line), built
  with QtCharts.
- **Manual correction** — edit a mis-counted duration, delete an entry, or add
  time by hand.
- **Mini widget + system tray** — closing the window doesn't quit the app; it
  drops to the tray and keeps running in the background, while a small always-on-top
  widget shows the active time.
- **English / Turkish UI** — switch instantly from the Settings tab.

Every user starts with **their own empty notebook**: data and settings live under
`%APPDATA%\StudyTracker`, never in the project folder.

---

## Installation

There are two ways. If you don't know Python, use **Option A**.

### Option A — Prebuilt `.exe` (easiest)

1. Download the latest `StudyTracker.exe` from the
   [Releases](../../releases) page.
2. Double-click it. No Python needed.

> **SmartScreen warning:** because the `.exe` is unsigned, Windows may show a
> *"Windows protected your PC / unrecognized app"* prompt on first launch. This is
> normal. To continue, click **"More info" → "Run anyway"**.

### Option B — From source (for people who know Python)

Requires **Python 3.11+** (tick "Add Python to PATH" during install).

```powershell
# 1) Get the code
git clone https://github.com/nurican1912/StudyTracker.git
cd StudyTracker

# 2) Install dependencies
pip install -r requirements.txt

# 3) Run
python main.py
```

---

## Building your own `.exe` (optional)

```powershell
pip install -r requirements.txt
pip install "pyinstaller>=6.15"
pyinstaller studytracker.spec
```

Output: `dist\StudyTracker.exe`. (This file is not committed; upload it to GitHub
Releases instead.)

---

## Platform & requirements

- **OS:** Windows 10/11.
- **To run from source:** Python 3.11+ and the packages in `requirements.txt`
  (PySide6, psutil, pywin32).
- The `.exe` needs nothing extra.

macOS/Linux are not supported yet; the platform-specific part (reading the
foreground window + idle time) sits behind a single interface, so it can be added
later.

---

## Usage tips

- **Pick your study apps:** in the "Study Apps" tab, tick your work apps
  (VS Code, Chrome, …). These drive both the focus-locked stopwatch and the daily
  study total.
- **Closing doesn't quit:** the window's X sends it to the tray; the stopwatch
  keeps running in the background. To really quit, right-click the tray icon →
  **Exit**.
- **Where your data lives:** `%APPDATA%\StudyTracker\studytracker.db` and
  `config.json`. Delete them to start fresh.

---

## Privacy

The app runs entirely offline. No data ever leaves your machine; there is no
account, login or synchronization. What you do stays on your computer.

---

## License

[MIT](LICENSE). Simple and permissive; no commercial intent.
