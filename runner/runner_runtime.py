from __future__ import annotations

import contextlib
import io
import json
import platform
import random
import signal
import sys
import traceback
from typing import Any


_REAL_STDOUT = sys.stdout

DEFAULT_TIMEOUT_MS = 5000
DEFAULT_MAX_OUTPUT_BYTES = 65536
MAX_ERROR_CHARS = 4096
MAX_TRACEBACK_CHARS = 4096
TENSOR_TAG = "__bagu_tensor__"


class _ExecutionTimeout(BaseException):
    """Raised on SIGALRM when user execution exceeds its budget."""


class _BoundedTextBuffer(io.TextIOBase):
    """In-memory text sink capped strictly by UTF-8 byte length."""

    def __init__(self, max_bytes: int) -> None:
        super().__init__()
        self._max_bytes = max(0, int(max_bytes))
        self._byte_len = 0
        self._chunks: list[bytes] = []
        self.truncated = False

    def writable(self) -> bool:
        return True

    def write(self, s: str) -> int:
        if not isinstance(s, str):
            s = str(s)
        total_chars = len(s)
        if not s:
            return 0
        if self._byte_len >= self._max_bytes:
            self.truncated = True
            return total_chars

        encoded = s.encode("utf-8", errors="replace")
        remaining = self._max_bytes - self._byte_len
        if len(encoded) <= remaining:
            self._chunks.append(encoded)
            self._byte_len += len(encoded)
        else:
            # Truncate cleanly on a UTF-8 character boundary.
            clipped = encoded[:remaining].decode("utf-8", errors="ignore").encode("utf-8")
            self._chunks.append(clipped)
            self._byte_len += len(clipped)
            self.truncated = True
        return total_chars

    def flush(self) -> None:
        return None

    def getvalue(self) -> str:
        return b"".join(self._chunks).decode("utf-8", errors="replace")


def _ns_to_ms(ns: int) -> float:
    return round(max(0, ns) / 1_000_000.0, 3)


def _bound_str(text: str, limit: int = MAX_ERROR_CHARS) -> str:
    if len(text) <= limit:
        return text
    return text[:limit] + "...[truncated]"


def _format_user_traceback(exc: BaseException) -> str:
    tb_lines = traceback.format_exception(type(exc), exc, exc.__traceback__)
    # Filter out harness frames above <submission> for clearer learner diagnostics.
    filtered: list[str] = []
    seen_submission = False
    for line in tb_lines:
        if 'File "<submission>"' in line:
            seen_submission = True
        if seen_submission or line == tb_lines[0] or line == tb_lines[-1]:
            filtered.append(line)
    text = "".join(filtered if seen_submission else tb_lines).strip()
    return _bound_str(text, MAX_TRACEBACK_CHARS)


def _write_json_response(payload: dict[str, Any]) -> None:
    _REAL_STDOUT.write(json.dumps(payload, ensure_ascii=False, allow_nan=False))
    _REAL_STDOUT.write("\n")
    _REAL_STDOUT.flush()


def _base_response(
    *,
    verdict: str,
    phase: str,
    error: str | None = None,
    startup_ms: float = 0.0,
    import_ms: float = 0.0,
    execution_ms: float = 0.0,
    validation_ms: float = 0.0,
    stdout: str = "",
    stderr: str = "",
    stdout_truncated: bool = False,
    stderr_truncated: bool = False,
    torch_available: bool = False,
    numpy_version: str | None = None,
    cases: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "verdict": verdict,
        "phase": phase,
        "error": _bound_str(error) if error is not None else None,
        "startup_ms": startup_ms,
        "import_ms": import_ms,
        "execution_ms": execution_ms,
        "validation_ms": validation_ms,
        "stdout": stdout,
        "stderr": stderr,
        "truncated": bool(stdout_truncated or stderr_truncated),
        "stdout_truncated": bool(stdout_truncated),
        "stderr_truncated": bool(stderr_truncated),
        "torch_available": torch_available,
        "python_version": platform.python_version(),
        "cases": cases if cases is not None else [],
    }
    if numpy_version is not None:
        payload["numpy_version"] = numpy_version
    return payload


def _seed_all(seed: int, np_mod: Any, torch_mod: Any | None) -> None:
    random.seed(seed)
    np_mod.random.seed(seed & 0xFFFFFFFF)
    if torch_mod is not None:
        torch_mod.manual_seed(seed)
        if hasattr(torch_mod, "cuda") and torch_mod.cuda.is_available():  # pragma: no cover
            torch_mod.cuda.manual_seed_all(seed)


def _materialize_tensor_spec(
    spec: dict[str, Any],
    *,
    default_seed: int,
    np_mod: Any,
    torch_mod: Any | None,
    config_err_cls: type[Exception],
) -> Any:
    backend = spec.get("backend", "numpy")
    if backend not in ("numpy", "torch"):
        raise config_err_cls(f"Unsupported tensor backend: {backend!r}")
    if backend == "torch" and torch_mod is None:
        raise config_err_cls("Fixture tensor requires torch, which is not installed")

    dtype_name = str(spec.get("dtype", "float32")).strip().lower()
    for prefix in ("torch.", "numpy.", "np."):
        if dtype_name.startswith(prefix):
            dtype_name = dtype_name[len(prefix) :]

    # Resolve dtype
    if backend == "numpy":
        if dtype_name == "bfloat16":
            raise config_err_cls("NumPy backend does not support bfloat16")
        if not hasattr(np_mod, dtype_name):
            raise config_err_cls(f"Unsupported NumPy dtype: {dtype_name!r}")
        np_dtype = getattr(np_mod, dtype_name)
    else:
        if not hasattr(torch_mod, dtype_name):
            raise config_err_cls(f"Unsupported PyTorch dtype: {dtype_name!r}")
        np_dtype = getattr(np_mod, dtype_name, np_mod.float32) if dtype_name != "bfloat16" else np_mod.float32

    if "values" in spec:
        raw_values = spec["values"]
        if backend == "torch":
            return torch_mod.tensor(raw_values, dtype=getattr(torch_mod, dtype_name))
        return np_mod.asarray(raw_values, dtype=np_dtype)

    generator = spec.get("generator")
    shape_raw = spec.get("shape")
    if not isinstance(generator, str):
        raise config_err_cls("Declarative tensor spec must provide 'values' or 'generator'")
    if not isinstance(shape_raw, list) or not all(isinstance(d, int) and not isinstance(d, bool) and d >= 0 for d in shape_raw):
        raise config_err_cls("Declarative tensor spec 'shape' must be a list of non-negative ints")
    shape = tuple(shape_raw)
    gen_seed = spec.get("seed", default_seed)
    if isinstance(gen_seed, bool) or not isinstance(gen_seed, int):
        raise config_err_cls("Declarative tensor spec 'seed' must be an int")

    rng = np_mod.random.default_rng(gen_seed)

    if generator == "randn":
        mean = float(spec.get("mean", 0.0))
        std = float(spec.get("std", 1.0))
        arr = (rng.standard_normal(shape) * std + mean).astype(np_dtype)
    elif generator in ("rand", "uniform"):
        low = float(spec.get("low", 0.0))
        high = float(spec.get("high", 1.0))
        arr = rng.uniform(low, high, size=shape).astype(np_dtype)
    elif generator == "randint":
        low = int(spec.get("low", 0))
        high = int(spec.get("high", 10))
        arr = rng.integers(low, high, size=shape).astype(np_dtype)
    elif generator == "zeros":
        arr = np_mod.zeros(shape, dtype=np_dtype)
    elif generator == "ones":
        arr = np_mod.ones(shape, dtype=np_dtype)
    elif generator == "full":
        fill_value = spec.get("fill_value", 0.0)
        arr = np_mod.full(shape, fill_value, dtype=np_dtype)
    elif generator == "arange":
        start = spec.get("start", 0)
        step = spec.get("step", 1)
        total = int(np_mod.prod(shape)) if shape else 1
        arr = (start + np_mod.arange(total) * step).reshape(shape).astype(np_dtype)
    elif generator == "causal_mask":
        if len(shape) < 2:
            raise config_err_cls("causal_mask requires at least 2 dimensions")
        seq_q, seq_k = shape[-2], shape[-1]
        base = np_mod.triu(np_mod.ones((seq_q, seq_k), dtype=bool), k=1)
        if dtype_name == "bool":
            arr = np_mod.broadcast_to(~base, shape).copy()
        else:
            fill_value = float(spec.get("fill_value", -np_mod.inf))
            float_mask = np_mod.where(base, fill_value, 0.0).astype(np_dtype)
            arr = np_mod.broadcast_to(float_mask, shape).copy()
    else:
        raise config_err_cls(f"Unsupported tensor generator: {generator!r}")

    if backend == "torch":
        return torch_mod.tensor(arr, dtype=getattr(torch_mod, dtype_name))
    return arr


def _materialize_value(
    value: Any,
    *,
    default_seed: int,
    input_backend: str,
    np_mod: Any,
    torch_mod: Any | None,
    config_err_cls: type[Exception],
    top_level: bool = False,
) -> Any:
    if isinstance(value, dict) and value.get(TENSOR_TAG) is True:
        return _materialize_tensor_spec(
            value,
            default_seed=default_seed,
            np_mod=np_mod,
            torch_mod=torch_mod,
            config_err_cls=config_err_cls,
        )
    if isinstance(value, dict):
        return {
            k: _materialize_value(
                v,
                default_seed=default_seed,
                input_backend="python",
                np_mod=np_mod,
                torch_mod=torch_mod,
                config_err_cls=config_err_cls,
            )
            for k, v in value.items()
        }
    if isinstance(value, list):
        if top_level and input_backend == "numpy":
            return np_mod.asarray(value)
        if top_level and input_backend == "torch":
            if torch_mod is None:
                raise config_err_cls("Fixture input_backend='torch' requires torch, which is not installed")
            return torch_mod.tensor(value)
        return [
            _materialize_value(
                v,
                default_seed=default_seed,
                input_backend="python",
                np_mod=np_mod,
                torch_mod=torch_mod,
                config_err_cls=config_err_cls,
            )
            for v in value
        ]
    return value


def _validate_request(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ValueError("Request payload must be a JSON object")
    code = raw.get("code")
    if not isinstance(code, str):
        raise ValueError("Request field 'code' must be a string")
    entrypoint = raw.get("entrypoint")
    if not isinstance(entrypoint, str) or not entrypoint.isidentifier():
        raise ValueError("Request field 'entrypoint' must be a valid Python identifier")
    timeout_ms = raw.get("timeout_ms", DEFAULT_TIMEOUT_MS)
    if isinstance(timeout_ms, bool) or not isinstance(timeout_ms, (int, float)) or timeout_ms <= 0:
        raise ValueError("Request field 'timeout_ms' must be a positive number")
    max_output_bytes = raw.get("max_output_bytes", DEFAULT_MAX_OUTPUT_BYTES)
    if isinstance(max_output_bytes, bool) or not isinstance(max_output_bytes, int) or max_output_bytes < 0:
        raise ValueError("Request field 'max_output_bytes' must be a non-negative integer")
    seed = raw.get("seed", 0)
    if seed is None:
        seed = 0
    if isinstance(seed, bool) or not isinstance(seed, int):
        raise ValueError("Request field 'seed' must be an integer")
    fixtures = raw.get("fixtures")
    if not isinstance(fixtures, list):
        raise ValueError("Request field 'fixtures' must be a list")
    required_modules = raw.get("required_modules", [])
    if required_modules is None:
        required_modules = []
    if not isinstance(required_modules, list) or not all(
        isinstance(m, str) and bool(m.strip()) for m in required_modules
    ):
        raise ValueError("Request field 'required_modules' must be a list of module names")
    return {
        "code": code,
        "entrypoint": entrypoint,
        "timeout_ms": float(timeout_ms),
        "max_output_bytes": int(max_output_bytes),
        "seed": int(seed),
        "fixtures": fixtures,
        "required_modules": required_modules,
    }


def _timeout_handler(signum: int, frame: Any) -> None:
    raise _ExecutionTimeout("Execution exceeded timeout budget")


@contextlib.contextmanager
def _execution_timer(remaining_ms: float):
    """Enforce execution budget via POSIX ITIMER_REAL when supported."""
    if remaining_ms <= 0:
        raise _ExecutionTimeout("Execution exceeded timeout budget")
    use_alarm = hasattr(signal, "setitimer") and hasattr(signal, "SIGALRM")
    if not use_alarm:
        yield
        return
    prev_handler = signal.getsignal(signal.SIGALRM)
    signal.signal(signal.SIGALRM, _timeout_handler)
    signal.setitimer(signal.ITIMER_REAL, max(0.001, remaining_ms / 1000.0))
    try:
        yield
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0.0)
        signal.signal(signal.SIGALRM, prev_handler)


def _is_missing_torch_error(exc: BaseException, torch_available: bool) -> bool:
    if torch_available:
        return False
    if isinstance(exc, ModuleNotFoundError):
        mod_name = exc.name or ""
        return mod_name == "torch" or mod_name.startswith("torch.")
    return False


def _uses_torch_spec(value: Any) -> bool:
    if isinstance(value, dict):
        if value.get(TENSOR_TAG) is True and value.get("backend") == "torch":
            return True
        return any(_uses_torch_spec(v) for v in value.values())
    if isinstance(value, list):
        return any(_uses_torch_spec(v) for v in value)
    return False


def _pick_overall_verdict(cases: list[dict[str, Any]]) -> str:
    precedence = {
        "AC": 0,
        "WA": 1,
        "RE": 2,
        "TLE": 3,
        "SYNTAX_ERROR": 4,
        "RUNNER_ERROR": 5,
    }
    best = "AC"
    for case in cases:
        v = case.get("verdict", "RUNNER_ERROR")
        if precedence.get(v, 5) > precedence.get(best, 0):
            best = v
    return best
