from __future__ import annotations

import contextlib
import time
from typing import Any
import numpy as np
import comparators

from runner_runtime import (
    _BoundedTextBuffer,
    _ExecutionTimeout,
    _base_response,
    _bound_str,
    _execution_timer,
    _format_user_traceback,
    _is_missing_torch_error,
    _materialize_value,
    _ns_to_ms,
    _pick_overall_verdict,
    _seed_all,
    _write_json_response,
)


def run_fixtures(
    req: dict[str, Any], fn: Any, torch_mod: Any, torch_available: bool,
    stdout_buf: _BoundedTextBuffer, stderr_buf: _BoundedTextBuffer,
    startup_ms: float, import_ms: float, execution_ns_total: int,
) -> int:
    timeout_ms = req["timeout_ms"]
    validation_ns_total = 0
    # Phase 4: execute and validate each fixture
    cases: list[dict[str, Any]] = []
    for idx, fx in enumerate(req["fixtures"]):
        case_id = str(fx.get("id", f"case-{idx + 1}"))
        case_name = str(fx.get("name", case_id))
        comp_id = fx["comparator_id"]
        comp_cfg = fx.get("comparator_config") or {}
        fx_seed = fx.get("seed")
        if fx_seed is None:
            fx_seed = req["seed"]
        input_backend = fx.get("input_backend", "python")

        if isinstance(fx_seed, bool) or not isinstance(fx_seed, int):
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RUNNER_ERROR",
                    "passed": False,
                    "phase": "validation",
                    "comparator_id": comp_id,
                    "seed": None,
                    "execution_ms": 0.0,
                    "validation_ms": 0.0,
                    "message": "fixture seed must be an integer",
                    "error": "fixture seed must be an integer",
                    "details": {},
                }
            )
            continue

        if input_backend not in ("python", "numpy", "torch"):
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RUNNER_ERROR",
                    "passed": False,
                    "phase": "validation",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": 0.0,
                    "validation_ms": 0.0,
                    "message": f"unsupported input_backend {input_backend!r}",
                    "error": f"unsupported input_backend {input_backend!r}",
                    "details": {},
                }
            )
            continue

        raw_args = fx.get("args", [])
        raw_kwargs = fx.get("kwargs", {})
        raw_expected = fx.get("expected", None)
        if not isinstance(raw_args, list) or not isinstance(raw_kwargs, dict):
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RUNNER_ERROR",
                    "passed": False,
                    "phase": "validation",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": 0.0,
                    "validation_ms": 0.0,
                    "message": "fixture 'args' must be a list and 'kwargs' must be an object",
                    "error": "fixture 'args' must be a list and 'kwargs' must be an object",
                    "details": {},
                }
            )
            continue

        try:
            call_args = [
                _materialize_value(
                    a,
                    default_seed=fx_seed,
                    input_backend=input_backend,
                    np_mod=np,
                    torch_mod=torch_mod,
                    config_err_cls=comparators.ComparatorConfigError,
                    top_level=True,
                )
                for a in raw_args
            ]
            call_kwargs = {
                k: _materialize_value(
                    v,
                    default_seed=fx_seed,
                    input_backend=input_backend,
                    np_mod=np,
                    torch_mod=torch_mod,
                    config_err_cls=comparators.ComparatorConfigError,
                    top_level=True,
                )
                for k, v in raw_kwargs.items()
            }
            expected_val = _materialize_value(
                raw_expected,
                default_seed=fx_seed,
                input_backend="python",
                np_mod=np,
                torch_mod=torch_mod,
                config_err_cls=comparators.ComparatorConfigError,
                top_level=False,
            )
            # Also materialize any tensor specs inside comparator_config (e.g. mask).
            resolved_cfg = _materialize_value(
                comp_cfg,
                default_seed=fx_seed,
                input_backend="python",
                np_mod=np,
                torch_mod=torch_mod,
                config_err_cls=comparators.ComparatorConfigError,
                top_level=False,
            )
        except Exception as exc:
            err_msg = _bound_str(f"Invalid fixture inputs: {exc}")
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RUNNER_ERROR",
                    "passed": False,
                    "phase": "validation",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": 0.0,
                    "validation_ms": 0.0,
                    "message": err_msg,
                    "error": err_msg,
                    "details": {},
                }
            )
            continue

        remaining_ms = timeout_ms - (execution_ns_total / 1_000_000.0)
        if remaining_ms <= 0:
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "TLE",
                    "passed": False,
                    "phase": "execution",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": 0.0,
                    "validation_ms": 0.0,
                    "message": f"Execution budget ({timeout_ms} ms) exhausted before fixture",
                    "error": f"Execution budget ({timeout_ms} ms) exhausted before fixture",
                    "details": {},
                }
            )
            break

        _seed_all(fx_seed, np, torch_mod)
        case_exec_start_ns = time.perf_counter_ns()
        try:
            with contextlib.redirect_stdout(stdout_buf), contextlib.redirect_stderr(stderr_buf):
                with _execution_timer(remaining_ms):
                    actual = fn(*call_args, **call_kwargs)
        except _ExecutionTimeout:
            case_exec_ns = time.perf_counter_ns() - case_exec_start_ns
            execution_ns_total += case_exec_ns
            msg = f"Fixture timed out after {_ns_to_ms(case_exec_ns)} ms (total budget {timeout_ms} ms)"
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "TLE",
                    "passed": False,
                    "phase": "execution",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": _ns_to_ms(case_exec_ns),
                    "validation_ms": 0.0,
                    "message": msg,
                    "error": msg,
                    "details": {},
                }
            )
            break
        except SystemExit as exc:
            case_exec_ns = time.perf_counter_ns() - case_exec_start_ns
            execution_ns_total += case_exec_ns
            msg = f"SystemExit: {exc.code}"
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RE",
                    "passed": False,
                    "phase": "execution",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": _ns_to_ms(case_exec_ns),
                    "validation_ms": 0.0,
                    "message": msg,
                    "error": msg,
                    "details": {},
                }
            )
            continue
        except Exception as exc:
            case_exec_ns = time.perf_counter_ns() - case_exec_start_ns
            execution_ns_total += case_exec_ns
            if _is_missing_torch_error(exc, torch_available):
                msg = "PyTorch ('torch') is not installed in the runner environment"
                cases.append(
                    {
                        "id": case_id,
                        "name": case_name,
                        "verdict": "RUNNER_ERROR",
                        "passed": False,
                        "phase": "import",
                        "comparator_id": comp_id,
                        "seed": fx_seed,
                        "execution_ms": _ns_to_ms(case_exec_ns),
                        "validation_ms": 0.0,
                        "message": msg,
                        "error": msg,
                        "details": {},
                    }
                )
            else:
                tb = _format_user_traceback(exc)
                cases.append(
                    {
                        "id": case_id,
                        "name": case_name,
                        "verdict": "RE",
                        "passed": False,
                        "phase": "execution",
                        "comparator_id": comp_id,
                        "seed": fx_seed,
                        "execution_ms": _ns_to_ms(case_exec_ns),
                        "validation_ms": 0.0,
                        "message": _bound_str(f"{type(exc).__name__}: {exc}"),
                        "error": tb,
                        "details": {},
                    }
                )
            continue

        case_exec_ns = time.perf_counter_ns() - case_exec_start_ns
        execution_ns_total += case_exec_ns

        if execution_ns_total / 1_000_000.0 > timeout_ms:
            msg = f"Execution exceeded budget ({timeout_ms} ms)"
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "TLE",
                    "passed": False,
                    "phase": "execution",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": _ns_to_ms(case_exec_ns),
                    "validation_ms": 0.0,
                    "message": msg,
                    "error": msg,
                    "details": {},
                }
            )
            break

        # Validate output with approved comparator (never evals user/card code).
        case_val_start_ns = time.perf_counter_ns()
        try:
            comp_res = comparators.run_comparator(
                comp_id,
                actual,
                expected_val,
                resolved_cfg,
                call_args,
                call_kwargs,
            )
        except comparators.ComparatorConfigError as exc:
            case_val_ns = time.perf_counter_ns() - case_val_start_ns
            validation_ns_total += case_val_ns
            msg = _bound_str(str(exc))
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RUNNER_ERROR",
                    "passed": False,
                    "phase": "validation",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": _ns_to_ms(case_exec_ns),
                    "validation_ms": _ns_to_ms(case_val_ns),
                    "message": msg,
                    "error": msg,
                    "details": {},
                }
            )
            continue
        except Exception as exc:
            case_val_ns = time.perf_counter_ns() - case_val_start_ns
            validation_ns_total += case_val_ns
            msg = _bound_str(f"Comparator failure: {type(exc).__name__}: {exc}")
            cases.append(
                {
                    "id": case_id,
                    "name": case_name,
                    "verdict": "RUNNER_ERROR",
                    "passed": False,
                    "phase": "validation",
                    "comparator_id": comp_id,
                    "seed": fx_seed,
                    "execution_ms": _ns_to_ms(case_exec_ns),
                    "validation_ms": _ns_to_ms(case_val_ns),
                    "message": msg,
                    "error": msg,
                    "details": {},
                }
            )
            continue

        case_val_ns = time.perf_counter_ns() - case_val_start_ns
        validation_ns_total += case_val_ns

        verdict = "AC" if comp_res.passed else "WA"
        cases.append(
            {
                "id": case_id,
                "name": case_name,
                "verdict": verdict,
                "passed": comp_res.passed,
                "phase": "complete" if comp_res.passed else "validation",
                "comparator_id": comp_id,
                "seed": fx_seed,
                "execution_ms": _ns_to_ms(case_exec_ns),
                "validation_ms": _ns_to_ms(case_val_ns),
                "message": _bound_str(comp_res.message),
                "error": None if comp_res.passed else _bound_str(comp_res.message),
                "details": comparators.sanitize_for_json(comp_res.details),
            }
        )

    overall_verdict = _pick_overall_verdict(cases)
    overall_phase = "complete"
    overall_error: str | None = None
    if overall_verdict != "AC":
        failing = next((c for c in cases if c["verdict"] == overall_verdict), None)
        if failing is not None:
            overall_phase = failing["phase"]
            overall_error = failing["error"] or failing["message"]

    _write_json_response(
        _base_response(
            verdict=overall_verdict,
            phase=overall_phase,
            error=overall_error,
            startup_ms=startup_ms,
            import_ms=import_ms,
            execution_ms=_ns_to_ms(execution_ns_total),
            validation_ms=_ns_to_ms(validation_ns_total),
            stdout=stdout_buf.getvalue(),
            stderr=stderr_buf.getvalue(),
            stdout_truncated=stdout_buf.truncated,
            stderr_truncated=stderr_buf.truncated,
            torch_available=torch_available,
            numpy_version=np.__version__,
            cases=cases,
        )
    )
    return 0
