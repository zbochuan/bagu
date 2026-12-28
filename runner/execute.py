"""Single-shot Python execution harness for Bagu (ADR-0006).

@see doc/subsystems/runner-and-privacy.md
Reads one JSON request from stdin and writes one RFC 8259 JSON response to
stdout. User stdout/stderr are captured separately with strict byte limits.
"""

from __future__ import annotations

import builtins
import contextlib
import importlib.util
import json
import os
import sys
import time
from typing import Any

from runner_runtime import (
    _BoundedTextBuffer,
    _ExecutionTimeout,
    _base_response,
    _execution_timer,
    _format_user_traceback,
    _is_missing_torch_error,
    _ns_to_ms,
    _seed_all,
    _uses_torch_spec,
    _validate_request,
    _write_json_response,
)


# Record script start before importing heavy dependencies.
_SCRIPT_START_NS = time.perf_counter_ns()


def main() -> int:
    # Phase 1: startup & request parsing
    try:
        raw_stdin = sys.stdin.read()
        raw_request = json.loads(raw_stdin) if raw_stdin.strip() else None
        req = _validate_request(raw_request)
    except Exception as exc:
        startup_ms = _ns_to_ms(time.perf_counter_ns() - _SCRIPT_START_NS)
        _write_json_response(
            _base_response(
                verdict="RUNNER_ERROR",
                phase="startup",
                error=f"Invalid request JSON: {type(exc).__name__}: {exc}",
                startup_ms=startup_ms,
            )
        )
        return 0

    startup_end_ns = time.perf_counter_ns()
    startup_ms = _ns_to_ms(startup_end_ns - _SCRIPT_START_NS)

    # Phase 2: trusted dependency imports (redirect stdout so import noise can't corrupt JSON)
    import_start_ns = time.perf_counter_ns()
    import_stdout_buf = _BoundedTextBuffer(req["max_output_bytes"])
    import_stderr_buf = _BoundedTextBuffer(req["max_output_bytes"])
    try:
        with contextlib.redirect_stdout(import_stdout_buf), contextlib.redirect_stderr(import_stderr_buf):
            import numpy as np

            # Ensure local harness directory is importable regardless of cwd.
            harness_dir = os.path.dirname(os.path.abspath(__file__))
            if harness_dir not in sys.path:
                sys.path.insert(0, harness_dir)

            import comparators
            from fixture_execution import run_fixtures

            # Validate required modules & torch availability before executing user code.
            for mod_name in req["required_modules"]:
                if importlib.util.find_spec(mod_name) is None:
                    import_ms = _ns_to_ms(time.perf_counter_ns() - import_start_ns)
                    _write_json_response(
                        _base_response(
                            verdict="RUNNER_ERROR",
                            phase="import",
                            error=f"Required module {mod_name!r} is not installed in the runner environment",
                            startup_ms=startup_ms,
                            import_ms=import_ms,
                        )
                    )
                    return 0

            # Pre-validate all fixture schemas, comparator IDs, forbidden keys, and torch flags.
            requires_torch = False
            for idx, fx in enumerate(req["fixtures"]):
                if not isinstance(fx, dict):
                    import_ms = _ns_to_ms(time.perf_counter_ns() - import_start_ns)
                    _write_json_response(
                        _base_response(
                            verdict="RUNNER_ERROR",
                            phase="validation",
                            error=f"Fixture at index {idx} must be an object",
                            startup_ms=startup_ms,
                            import_ms=import_ms,
                            numpy_version=np.__version__,
                        )
                    )
                    return 0
                try:
                    comparators.reject_forbidden_keys(fx, f"fixture[{idx}]")
                    comp_id = fx.get("comparator_id")
                    if not isinstance(comp_id, str) or comp_id not in comparators.APPROVED_COMPARATORS:
                        raise comparators.ComparatorConfigError(
                            f"Fixture {fx.get('id', idx)!r} uses unknown or unapproved comparator_id: {comp_id!r}"
                        )
                    comp_cfg = fx.get("comparator_config")
                    if comp_cfg is not None:
                        if not isinstance(comp_cfg, dict):
                            raise comparators.ComparatorConfigError(
                                f"Fixture {fx.get('id', idx)!r} comparator_config must be an object"
                            )
                        comparators.reject_forbidden_keys(comp_cfg, f"fixture[{idx}].comparator_config")
                except comparators.ComparatorConfigError as exc:
                    import_ms = _ns_to_ms(time.perf_counter_ns() - import_start_ns)
                    _write_json_response(
                        _base_response(
                            verdict="RUNNER_ERROR",
                            phase="validation",
                            error=str(exc),
                            startup_ms=startup_ms,
                            import_ms=import_ms,
                            numpy_version=np.__version__,
                        )
                    )
                    return 0
                if fx.get("requires_torch") is True:
                    requires_torch = True
                if fx.get("input_backend") == "torch":
                    requires_torch = True
                if _uses_torch_spec(fx.get("args")) or _uses_torch_spec(fx.get("kwargs")) or _uses_torch_spec(fx.get("expected")) or _uses_torch_spec(fx.get("comparator_config")):
                    requires_torch = True

            torch_mod = None
            torch_available = False
            if requires_torch:
                torch_mod = comparators.get_torch_module()
                torch_available = torch_mod is not None
                if not torch_available:
                    import_ms = _ns_to_ms(time.perf_counter_ns() - import_start_ns)
                    err = comparators.get_torch_error() or "ModuleNotFoundError: No module named 'torch'"
                    _write_json_response(
                        _base_response(
                            verdict="RUNNER_ERROR",
                            phase="import",
                            error=f"Fixture requires PyTorch, which is not installed in the runner environment ({err})",
                            startup_ms=startup_ms,
                            import_ms=import_ms,
                            torch_available=False,
                            numpy_version=np.__version__,
                        )
                    )
                    return 0
            else:
                # Non-fatal availability probe for reporting.
                torch_available = importlib.util.find_spec("torch") is not None
    except Exception as exc:
        import_ms = _ns_to_ms(time.perf_counter_ns() - import_start_ns)
        _write_json_response(
            _base_response(
                verdict="RUNNER_ERROR",
                phase="import",
                error=f"{type(exc).__name__}: {exc}",
                startup_ms=startup_ms,
                import_ms=import_ms,
            )
        )
        return 0

    import_ms = _ns_to_ms(time.perf_counter_ns() - import_start_ns)

    # Phase 3: compile & execute user code under bounded stdout/stderr + execution budget
    stdout_buf = _BoundedTextBuffer(req["max_output_bytes"])
    stderr_buf = _BoundedTextBuffer(req["max_output_bytes"])
    timeout_ms = req["timeout_ms"]
    execution_ns_total = 0

    # Compile user code first so syntax errors never run.
    compile_start_ns = time.perf_counter_ns()
    try:
        compiled = compile(req["code"], "<submission>", "exec")
    except SyntaxError as exc:
        execution_ns_total += time.perf_counter_ns() - compile_start_ns
        detail = f"SyntaxError: {exc.msg} (line {exc.lineno}, column {exc.offset})"
        if exc.text:
            detail += f"\n{exc.text.rstrip()}"
        _write_json_response(
            _base_response(
                verdict="SYNTAX_ERROR",
                phase="syntax",
                error=detail,
                startup_ms=startup_ms,
                import_ms=import_ms,
                execution_ms=_ns_to_ms(execution_ns_total),
                torch_available=torch_available,
                numpy_version=np.__version__,
            )
        )
        return 0
    execution_ns_total += time.perf_counter_ns() - compile_start_ns

    namespace: dict[str, Any] = {
        "__name__": "__submission__",
        "__builtins__": builtins,
    }

    # Execute module top-level code (including user's own imports).
    _seed_all(req["seed"], np, torch_mod)
    remaining_ms = timeout_ms - (execution_ns_total / 1_000_000.0)
    exec_start_ns = time.perf_counter_ns()
    try:
        with contextlib.redirect_stdout(stdout_buf), contextlib.redirect_stderr(stderr_buf):
            with _execution_timer(remaining_ms):
                exec(compiled, namespace)
    except _ExecutionTimeout:
        execution_ns_total += time.perf_counter_ns() - exec_start_ns
        _write_json_response(
            _base_response(
                verdict="TLE",
                phase="execution",
                error=f"Execution timed out after {_ns_to_ms(execution_ns_total)} ms (budget {timeout_ms} ms)",
                startup_ms=startup_ms,
                import_ms=import_ms,
                execution_ms=_ns_to_ms(execution_ns_total),
                stdout=stdout_buf.getvalue(),
                stderr=stderr_buf.getvalue(),
                stdout_truncated=stdout_buf.truncated,
                stderr_truncated=stderr_buf.truncated,
                torch_available=torch_available,
                numpy_version=np.__version__,
            )
        )
        return 0
    except SystemExit as exc:
        execution_ns_total += time.perf_counter_ns() - exec_start_ns
        _write_json_response(
            _base_response(
                verdict="RE",
                phase="execution",
                error=f"SystemExit: {exc.code}",
                startup_ms=startup_ms,
                import_ms=import_ms,
                execution_ms=_ns_to_ms(execution_ns_total),
                stdout=stdout_buf.getvalue(),
                stderr=stderr_buf.getvalue(),
                stdout_truncated=stdout_buf.truncated,
                stderr_truncated=stderr_buf.truncated,
                torch_available=torch_available,
                numpy_version=np.__version__,
            )
        )
        return 0
    except Exception as exc:
        execution_ns_total += time.perf_counter_ns() - exec_start_ns
        if _is_missing_torch_error(exc, torch_available):
            _write_json_response(
                _base_response(
                    verdict="RUNNER_ERROR",
                    phase="import",
                    error="PyTorch ('torch') is not installed in the runner environment",
                    startup_ms=startup_ms,
                    import_ms=import_ms,
                    execution_ms=_ns_to_ms(execution_ns_total),
                    stdout=stdout_buf.getvalue(),
                    stderr=stderr_buf.getvalue(),
                    stdout_truncated=stdout_buf.truncated,
                    stderr_truncated=stderr_buf.truncated,
                    torch_available=torch_available,
                    numpy_version=np.__version__,
                )
            )
            return 0
        _write_json_response(
            _base_response(
                verdict="RE",
                phase="execution",
                error=_format_user_traceback(exc),
                startup_ms=startup_ms,
                import_ms=import_ms,
                execution_ms=_ns_to_ms(execution_ns_total),
                stdout=stdout_buf.getvalue(),
                stderr=stderr_buf.getvalue(),
                stdout_truncated=stdout_buf.truncated,
                stderr_truncated=stderr_buf.truncated,
                torch_available=torch_available,
                numpy_version=np.__version__,
            )
        )
        return 0
    execution_ns_total += time.perf_counter_ns() - exec_start_ns

    if execution_ns_total / 1_000_000.0 > timeout_ms:
        _write_json_response(
            _base_response(
                verdict="TLE",
                phase="execution",
                error=f"Execution timed out after {_ns_to_ms(execution_ns_total)} ms (budget {timeout_ms} ms)",
                startup_ms=startup_ms,
                import_ms=import_ms,
                execution_ms=_ns_to_ms(execution_ns_total),
                stdout=stdout_buf.getvalue(),
                stderr=stderr_buf.getvalue(),
                stdout_truncated=stdout_buf.truncated,
                stderr_truncated=stderr_buf.truncated,
                torch_available=torch_available,
                numpy_version=np.__version__,
            )
        )
        return 0

    entrypoint = req["entrypoint"]
    fn = namespace.get(entrypoint)
    if fn is None or not callable(fn):
        _write_json_response(
            _base_response(
                verdict="RE",
                phase="execution",
                error=f"Entrypoint {entrypoint!r} is missing or not callable",
                startup_ms=startup_ms,
                import_ms=import_ms,
                execution_ms=_ns_to_ms(execution_ns_total),
                stdout=stdout_buf.getvalue(),
                stderr=stderr_buf.getvalue(),
                stdout_truncated=stdout_buf.truncated,
                stderr_truncated=stderr_buf.truncated,
                torch_available=torch_available,
                numpy_version=np.__version__,
            )
        )
        return 0

    # If user code imported torch dynamically and it exists, get a handle for seeding.
    if torch_mod is None and "torch" in sys.modules:
        torch_mod = sys.modules["torch"]
        torch_available = True

    return run_fixtures(
        req, fn, torch_mod, torch_available, stdout_buf, stderr_buf,
        startup_ms, import_ms, execution_ns_total,
    )


if __name__ == "__main__":
    raise SystemExit(main())
