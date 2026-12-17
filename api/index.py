"""Vercel Python Serverless Function entrypoint."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.server import WeatherRequestHandler  # noqa: E402


class handler(WeatherRequestHandler):
    """Expose the shared HTTP handler to Vercel's Python runtime."""
