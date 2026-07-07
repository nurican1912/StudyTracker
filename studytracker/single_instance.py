"""Single-instance guard (CLAUDE.md: app must not open twice).

Uses a QLocalServer/QLocalSocket named pipe. If another instance already owns
the name, we signal it to show its window and then exit. Otherwise we become the
owner and listen for future "show" pings.
"""

from __future__ import annotations

from PySide6.QtCore import QObject, Signal
from PySide6.QtNetwork import QLocalServer, QLocalSocket

_SERVER_NAME = "StudyTracker.single-instance"


class SingleInstance(QObject):
    #: Emitted when a second launch pings this (already running) instance.
    activated = Signal()

    def __init__(self) -> None:
        super().__init__()
        self._server: QLocalServer | None = None

    def try_acquire(self) -> bool:
        """Return True if we are the primary instance, False if one is running."""
        socket = QLocalSocket()
        socket.connectToServer(_SERVER_NAME)
        if socket.waitForConnected(200):
            # Another instance is alive — ask it to surface, then we bow out.
            socket.write(b"show")
            socket.flush()
            socket.waitForBytesWritten(200)
            socket.disconnectFromServer()
            return False

        # No server responded. Remove any stale socket file and start listening.
        QLocalServer.removeServer(_SERVER_NAME)
        self._server = QLocalServer(self)
        self._server.newConnection.connect(self._on_new_connection)
        if not self._server.listen(_SERVER_NAME):
            # Could not listen; allow the app to run anyway (best-effort guard).
            return True
        return True

    def _on_new_connection(self) -> None:
        if self._server is None:
            return
        conn = self._server.nextPendingConnection()
        if conn is not None:
            conn.readyRead.connect(lambda c=conn: self._handle(c))
            conn.disconnected.connect(conn.deleteLater)

    def _handle(self, conn: QLocalSocket) -> None:
        _ = conn.readAll()
        self.activated.emit()
