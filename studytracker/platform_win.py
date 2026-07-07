"""Windows implementation of the platform interface (pywin32 + psutil).

- Foreground window: GetForegroundWindow -> pid -> psutil name + window title.
- Idle time: GetLastInputInfo vs GetTickCount.
- Autostart: HKCU Run registry key pointing at the current executable.
"""

from __future__ import annotations

import sys

import psutil
import win32api
import win32con
import win32gui
import win32process

try:
    import winreg
except ImportError:  # pragma: no cover - non-Windows
    winreg = None  # type: ignore

from .platform_base import ForegroundInfo, PlatformBase

_RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
_RUN_VALUE = "StudyTracker"


class WinPlatform(PlatformBase):
    def __init__(self) -> None:
        # Tiny cache: mapping pid -> process name to avoid re-opening handles
        # for the same foreground process every tick.
        self._name_cache: dict[int, str] = {}

    def get_foreground(self) -> ForegroundInfo | None:
        try:
            hwnd = win32gui.GetForegroundWindow()
        except Exception:
            return None
        if not hwnd:
            return None
        try:
            _, pid = win32process.GetWindowThreadProcessId(hwnd)
        except Exception:
            return None
        if not pid:
            return None

        name = self._name_cache.get(pid)
        if name is None:
            try:
                name = psutil.Process(pid).name()
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                name = ""
            except Exception:
                name = ""
            # Keep the cache small; foreground pids churn slowly.
            if len(self._name_cache) > 256:
                self._name_cache.clear()
            self._name_cache[pid] = name

        if not name:
            return None

        try:
            title = win32gui.GetWindowText(hwnd) or ""
        except Exception:
            title = ""

        return ForegroundInfo(process_name=name, title=title, pid=pid)

    def get_idle_seconds(self) -> float:
        try:
            last_input = win32api.GetLastInputInfo()
            now = win32api.GetTickCount()
            millis = now - last_input
            if millis < 0:
                # GetTickCount wraps roughly every 49 days; treat as "just active".
                return 0.0
            return millis / 1000.0
        except Exception:
            return 0.0

    # -- autostart ---------------------------------------------------------
    def _run_command(self, exe_path: str | None) -> str:
        exe = exe_path or sys.executable
        # When frozen (PyInstaller), sys.executable IS the app exe. When running
        # from source, launch the interpreter with main.py.
        if getattr(sys, "frozen", False):
            return f'"{exe}"'
        main_script = sys.argv[0]
        return f'"{exe}" "{main_script}"'

    def set_autostart(self, enabled: bool, exe_path: str | None = None) -> bool:
        if winreg is None:
            return False
        try:
            with winreg.OpenKey(
                winreg.HKEY_CURRENT_USER, _RUN_KEY, 0, winreg.KEY_SET_VALUE
            ) as key:
                if enabled:
                    winreg.SetValueEx(
                        key, _RUN_VALUE, 0, winreg.REG_SZ, self._run_command(exe_path)
                    )
                else:
                    try:
                        winreg.DeleteValue(key, _RUN_VALUE)
                    except FileNotFoundError:
                        pass
            return True
        except OSError:
            return False

    def is_autostart(self) -> bool:
        if winreg is None:
            return False
        try:
            with winreg.OpenKey(
                winreg.HKEY_CURRENT_USER, _RUN_KEY, 0, winreg.KEY_READ
            ) as key:
                winreg.QueryValueEx(key, _RUN_VALUE)
                return True
        except OSError:
            return False


# win32con is imported to keep the pywin32 dependency explicit/available for
# future window operations; referenced here so linters don't flag it.
_ = win32con
