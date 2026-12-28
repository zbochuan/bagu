from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any


RUNNER_DIR = Path(__file__).resolve().parent
EXECUTE_PY = RUNNER_DIR / "execute.py"


def run_harness(payload: dict[str, Any] | str, *, timeout_s: float = 15.0) -> dict[str, Any]:
    raw_in = payload if isinstance(payload, str) else json.dumps(payload)
    proc = subprocess.run(
        [sys.executable, str(EXECUTE_PY)],
        input=raw_in,
        text=True,
        capture_output=True,
        timeout=timeout_s,
        check=False,
    )
    assert proc.returncode == 0, f"harness crashed (rc={proc.returncode}): stderr={proc.stderr!r}"
    # Output must be strictly valid single JSON (no NaN/Infinity literals, no user stdout bleed).
    data = json.loads(proc.stdout)
    assert isinstance(data, dict)
    for timing_key in ("startup_ms", "import_ms", "execution_ms", "validation_ms"):
        assert timing_key in data
        assert isinstance(data[timing_key], (int, float))
        assert data[timing_key] >= 0.0
    assert data["python_version"].startswith("3.12.")
    return data
