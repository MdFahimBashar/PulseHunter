"""Own and stop an ephemeral browser fixture, even when the test runner disconnects."""

import os
import socket
import sys
import tempfile
import threading
from pathlib import Path

import uvicorn

from pulsehunter.operations.api import create_app


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        key = os.getenv("PH_TEST_ADMIN")
        app = create_app(
            Path(tmp) / "snapshot.sqlite3",
            demo=not key,
            org="Fixture organization" if key else "Northstar Logistics",
            credentials={"Administrator": key} if key else {},
        )
        server = uvicorn.Server(uvicorn.Config(app, access_log=False, log_level="warning"))

        def supervise() -> None:
            print(sock.getsockname()[1], flush=True)
            sys.stdin.readline()
            server.should_exit = True

        threading.Thread(target=supervise, daemon=True).start()
        server.run(sockets=[sock])


if __name__ == "__main__":
    main()
