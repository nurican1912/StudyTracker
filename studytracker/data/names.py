"""Friendly display names for process executables (SPEC §3.2).

A simple mapping table is enough; unknown processes are shown by their raw exe
name. The user can override/extend this via config ("friendly_names").
"""

from __future__ import annotations

# Keys are lowercased process names, values are user-facing (Turkish-friendly)
# display names. Matching is case-insensitive.
DEFAULT_FRIENDLY_NAMES: dict[str, str] = {
    "code.exe": "VS Code",
    "code - insiders.exe": "VS Code Insiders",
    "chrome.exe": "Chrome",
    "msedge.exe": "Edge",
    "firefox.exe": "Firefox",
    "brave.exe": "Brave",
    "claude.exe": "Claude",
    "devenv.exe": "Visual Studio",
    "pycharm64.exe": "PyCharm",
    "idea64.exe": "IntelliJ IDEA",
    "clion64.exe": "CLion",
    "webstorm64.exe": "WebStorm",
    "sublime_text.exe": "Sublime Text",
    "notepad.exe": "Not Defteri",
    "notepad++.exe": "Notepad++",
    "windowsterminal.exe": "Terminal",
    "powershell.exe": "PowerShell",
    "pwsh.exe": "PowerShell",
    "cmd.exe": "Komut İstemi",
    "winword.exe": "Word",
    "excel.exe": "Excel",
    "powerpnt.exe": "PowerPoint",
    "acrobat.exe": "Acrobat",
    "acrord32.exe": "Acrobat Reader",
    "sumatrapdf.exe": "SumatraPDF",
    "obsidian.exe": "Obsidian",
    "notion.exe": "Notion",
    "zoom.exe": "Zoom",
    "teams.exe": "Teams",
    "ms-teams.exe": "Teams",
    "slack.exe": "Slack",
    "discord.exe": "Discord",
    "steam.exe": "Steam",
    "spotify.exe": "Spotify",
    "explorer.exe": "Dosya Gezgini",
    "matlab.exe": "MATLAB",
    "rstudio.exe": "RStudio",
    "jupyter-lab.exe": "JupyterLab",
    "anki.exe": "Anki",
}


def friendly_name(process_name: str, overrides: dict[str, str] | None = None) -> str:
    """Return a display name for a process; fall back to the raw exe name."""
    if not process_name:
        return "Bilinmeyen"
    key = process_name.lower()
    if overrides and key in overrides:
        return overrides[key]
    return DEFAULT_FRIENDLY_NAMES.get(key, process_name)
