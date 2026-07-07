# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller build spec for StudyTracker (SPEC §10).

Produces a single, double-clickable, windowed .exe (no console) that needs no
Python install. Build with:

    pip install "pyinstaller>=6.15"
    pyinstaller studytracker.spec

Output: dist/StudyTracker.exe  (upload to GitHub Releases; do NOT commit it).
"""

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=[],
    datas=[('studytracker/assets/icon.ico', 'studytracker/assets')],
    # pywin32 sometimes needs these picked up explicitly.
    hiddenimports=['win32timezone', 'pywintypes', 'pythoncom'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    # Trim heavy PySide6 modules we don't use to keep the exe smaller.
    excludes=[
        'PySide6.QtWebEngineCore',
        'PySide6.QtWebEngineWidgets',
        'PySide6.QtQuick',
        'PySide6.QtQml',
        'PySide6.Qt3DCore',
        'PySide6.QtMultimedia',
        'PySide6.QtWebSockets',
        'PySide6.QtPdf',
        'PySide6.QtDataVisualization',
        'tkinter',
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='StudyTracker',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,             # windowed app, no console window
    disable_windowed_traceback=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon='studytracker/assets/icon.ico',
)
