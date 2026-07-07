"""Programmatically drawn app icon (a small clock), so the repo needs no binary
asset for the tray/window icon. Kept deliberately tiny.
"""

from __future__ import annotations

from PySide6.QtCore import QRectF, Qt
from PySide6.QtGui import QBrush, QColor, QIcon, QPainter, QPen, QPixmap


def app_pixmap(size: int = 64) -> QPixmap:
    pm = QPixmap(size, size)
    pm.fill(Qt.GlobalColor.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)

    margin = size * 0.08
    rect = QRectF(margin, margin, size - 2 * margin, size - 2 * margin)

    # Face
    p.setBrush(QBrush(QColor("#2d6cdf")))
    p.setPen(QPen(QColor("#1b4fb0"), max(1.0, size * 0.03)))
    p.drawEllipse(rect)

    # Hands
    cx, cy = size / 2, size / 2
    p.setPen(QPen(QColor("white"), max(1.5, size * 0.045), Qt.PenStyle.SolidLine,
                  Qt.PenCapStyle.RoundCap))
    p.drawLine(int(cx), int(cy), int(cx), int(cy - size * 0.26))          # minute
    p.drawLine(int(cx), int(cy), int(cx + size * 0.17), int(cy + size * 0.04))  # hour
    p.end()
    return pm


def app_icon() -> QIcon:
    icon = QIcon()
    for s in (16, 24, 32, 48, 64, 128):
        icon.addPixmap(app_pixmap(s))
    return icon
