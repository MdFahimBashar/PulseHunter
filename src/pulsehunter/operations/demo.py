"""Compose entry point. This container only exposes the simulated workspace."""

from pathlib import Path

from .api import create_app

app = create_app(Path.home() / ".console" / "demo.sqlite3", demo=True)
