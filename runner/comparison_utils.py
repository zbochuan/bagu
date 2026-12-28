from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any
import numpy as np


FORBIDDEN_EXECUTABLE_KEYS = frozenset(
    {
        "code",
        "fn",
        "func",
        "function",
        "hook",
        "validator",
        "comparator_code",
        "setup_code",
        "teardown_code",
        "script",
        "command",
        "cmd",
        "eval",
        "exec",
        "python",
        "module",
        "import_path",
    }
)

_TORCH_CACHE: dict[str, Any] = {"checked": False, "module": None, "error": None}


class ComparatorConfigError(Exception):
    """Raised when a fixture, comparator ID, or comparator config is invalid."""


@dataclass
class ComparatorResult:
    passed: bool
    message: str
    details: dict[str, Any] = field(default_factory=dict)


def get_torch_module() -> Any | None:
    """Lazily detect PyTorch without making it a hard dependency."""
    if not _TORCH_CACHE["checked"]:
        _TORCH_CACHE["checked"] = True
        try:
            import torch  # type: ignore[import-not-found]

            _TORCH_CACHE["module"] = torch
        except Exception as exc:  # pragma: no cover - depends on local env
            _TORCH_CACHE["module"] = None
            _TORCH_CACHE["error"] = f"{type(exc).__name__}: {exc}"
    return _TORCH_CACHE["module"]


def is_torch_available() -> bool:
    return get_torch_module() is not None


def get_torch_error() -> str | None:
    get_torch_module()
    return _TORCH_CACHE["error"]


def is_torch_tensor(value: Any) -> bool:
    torch = _TORCH_CACHE["module"]
    if torch is None:
        return False
    return isinstance(value, torch.Tensor)


def reject_forbidden_keys(obj: Any, context: str) -> None:
    """Fail closed if a fixture or config contains executable hook keys."""
    if isinstance(obj, dict):
        for key in obj:
            if isinstance(key, str) and key.lower() in FORBIDDEN_EXECUTABLE_KEYS:
                raise ComparatorConfigError(
                    f"Forbidden executable key {key!r} in {context}"
                )


def sanitize_for_json(value: Any, *, max_items: int = 64, max_str: int = 512) -> Any:
    """Convert arbitrary values into bounded, RFC 8259 JSON-safe primitives."""
    if value is None or isinstance(value, (bool, int)):
        return value
    if isinstance(value, float):
        if math.isnan(value):
            return "NaN"
        if math.isinf(value):
            return "Infinity" if value > 0 else "-Infinity"
        return value
    if isinstance(value, str):
        if len(value) > max_str:
            return value[:max_str] + "...[truncated]"
        return value
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return sanitize_for_json(float(value), max_items=max_items, max_str=max_str)
    if isinstance(value, np.ndarray):
        return {
            "shape": list(value.shape),
            "dtype": normalize_dtype_name(value.dtype),
            "preview": sanitize_for_json(
                value.reshape(-1)[: min(8, value.size)].tolist(),
                max_items=8,
                max_str=max_str,
            ),
        }
    if is_torch_tensor(value):
        return {
            "shape": list(value.shape),
            "dtype": normalize_dtype_name(value.dtype),
            "preview": sanitize_for_json(
                value.detach().cpu().reshape(-1)[: min(8, value.numel())].tolist(),
                max_items=8,
                max_str=max_str,
            ),
        }
    if isinstance(value, (list, tuple)):
        items = [
            sanitize_for_json(v, max_items=max_items, max_str=max_str)
            for v in value[:max_items]
        ]
        if len(value) > max_items:
            items.append(f"...(+{len(value) - max_items} more)")
        return items
    if isinstance(value, dict):
        out: dict[str, Any] = {}
        for idx, (k, v) in enumerate(value.items()):
            if idx >= max_items:
                out["..."] = f"+{len(value) - max_items} more keys"
                break
            out[sanitize_for_json(str(k), max_items=max_items, max_str=128)] = (
                sanitize_for_json(v, max_items=max_items, max_str=max_str)
            )
        return out
    return sanitize_for_json(repr(value), max_items=max_items, max_str=max_str)


_DTYPE_ALIASES = {
    "fp16": "float16",
    "half": "float16",
    "bf16": "bfloat16",
    "fp32": "float32",
    "float": "float32",
    "single": "float32",
    "fp64": "float64",
    "double": "float64",
    "long": "int64",
    "int": "int64",
    "short": "int16",
    "byte": "uint8",
    "boolean": "bool",
    "bool_": "bool",
}


def normalize_dtype_name(dtype: Any) -> str:
    """Normalize numpy/torch dtype objects or strings to canonical base names."""
    name = str(dtype).strip().lower()
    for prefix in ("torch.", "numpy.", "np."):
        if name.startswith(prefix):
            name = name[len(prefix) :]
    return _DTYPE_ALIASES.get(name, name)


def _to_array_with_meta(value: Any) -> tuple[np.ndarray, str, str]:
    """Convert numpy array, torch tensor, or Python sequence/scalar to ndarray.

    Returns (ndarray, canonical_dtype_name, source_backend).
    """
    if is_torch_tensor(value):
        dtype_name = normalize_dtype_name(value.dtype)
        tensor = value.detach().cpu()
        # NumPy does not have a built-in bfloat16 dtype; upcast for numeric checks.
        if dtype_name == "bfloat16":
            arr = tensor.to(get_torch_module().float32).numpy()
        else:
            arr = tensor.numpy()
        return arr, dtype_name, "torch"
    if isinstance(value, np.ndarray):
        return value, normalize_dtype_name(value.dtype), "numpy"
    if isinstance(value, (np.generic,)):
        arr = np.asarray(value)
        return arr, normalize_dtype_name(arr.dtype), "numpy"
    try:
        arr = np.asarray(value)
    except Exception as exc:
        raise ComparatorConfigError(f"Cannot convert value to array: {exc}") from exc
    return arr, normalize_dtype_name(arr.dtype), "python"


def _validate_non_negative_float(config: dict[str, Any], key: str, default: float) -> float:
    raw = config.get(key, default)
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        raise ComparatorConfigError(f"Config {key!r} must be a non-negative number")
    val = float(raw)
    if math.isnan(val) or math.isinf(val) or val < 0.0:
        raise ComparatorConfigError(f"Config {key!r} must be finite and >= 0")
    return val


def _validate_bool(config: dict[str, Any], key: str, default: bool) -> bool:
    raw = config.get(key, default)
    if not isinstance(raw, bool):
        raise ComparatorConfigError(f"Config {key!r} must be a boolean")
    return raw


def _validate_optional_shape(config: dict[str, Any], key: str = "shape") -> tuple[int, ...] | None:
    if key not in config or config[key] is None:
        return None
    raw = config[key]
    if not isinstance(raw, (list, tuple)):
        raise ComparatorConfigError(f"Config {key!r} must be a list of integers")
    dims: list[int] = []
    for d in raw:
        if isinstance(d, bool) or not isinstance(d, int) or d < 0:
            raise ComparatorConfigError(f"Config {key!r} dimensions must be non-negative ints")
        dims.append(d)
    return tuple(dims)


def _validate_optional_int(config: dict[str, Any], key: str, default: int | None = None) -> int | None:
    raw = config.get(key, default)
    if raw is None:
        return None
    if isinstance(raw, bool) or not isinstance(raw, int):
        raise ComparatorConfigError(f"Config {key!r} must be an integer")
    return raw


def _compute_error_stats(
    actual: np.ndarray, expected: np.ndarray, *, atol: float, rtol: float, equal_nan: bool
) -> tuple[bool, dict[str, Any]]:
    a = np.asarray(actual, dtype=np.float64) if actual.dtype != np.bool_ else actual.astype(np.float64)
    e = np.asarray(expected, dtype=np.float64) if expected.dtype != np.bool_ else expected.astype(np.float64)

    close_mask = np.isclose(a, e, rtol=rtol, atol=atol, equal_nan=equal_nan)
    all_close = bool(np.all(close_mask))

    abs_diff = np.abs(a - e)
    # Safe relative diff where expected is non-zero
    with np.errstate(divide="ignore", invalid="ignore"):
        denom = np.where(np.abs(e) > 0, np.abs(e), np.nan)
        rel_diff = np.where(np.isnan(denom), np.where(abs_diff == 0, 0.0, np.inf), abs_diff / denom)

    finite_abs = abs_diff[np.isfinite(abs_diff)]
    max_abs = float(np.max(finite_abs)) if finite_abs.size else (0.0 if abs_diff.size == 0 else float("nan"))
    finite_rel = rel_diff[np.isfinite(rel_diff)]
    max_rel = float(np.max(finite_rel)) if finite_rel.size else (0.0 if rel_diff.size == 0 else float("nan"))

    stats: dict[str, Any] = {
        "max_abs_err": sanitize_for_json(max_abs),
        "max_rel_err": sanitize_for_json(max_rel),
        "mismatch_count": int(np.sum(~close_mask)),
        "total_elements": int(close_mask.size),
    }

    if not all_close:
        bad_indices = np.argwhere(~close_mask)
        if bad_indices.size > 0:
            first_idx = tuple(int(i) for i in bad_indices[0])
            stats["first_mismatch"] = {
                "index": list(first_idx),
                "actual": sanitize_for_json(actual[first_idx]),
                "expected": sanitize_for_json(expected[first_idx]),
            }

    return all_close, stats


def _check_nan_inf_policy(
    arr: np.ndarray, *, allow_nan: bool, allow_inf: bool, label: str = "actual"
) -> ComparatorResult | None:
    if arr.dtype.kind not in ("f", "c"):
        return None
    nan_count = int(np.sum(np.isnan(arr)))
    inf_count = int(np.sum(np.isinf(arr)))
    if not allow_nan and nan_count > 0:
        return ComparatorResult(
            passed=False,
            message=f"{label} contains {nan_count} NaN value(s)",
            details={"nan_count": nan_count, "inf_count": inf_count, "shape": list(arr.shape)},
        )
    if not allow_inf and inf_count > 0:
        return ComparatorResult(
            passed=False,
            message=f"{label} contains {inf_count} Inf value(s)",
            details={"nan_count": nan_count, "inf_count": inf_count, "shape": list(arr.shape)},
        )
    return None


def _normalize_axis(axis: int, ndim: int) -> int:
    if ndim == 0:
        raise ComparatorConfigError("Cannot apply axis check to a 0-D scalar tensor")
    norm = axis if axis >= 0 else ndim + axis
    if norm < 0 or norm >= ndim:
        raise ComparatorConfigError(f"axis {axis} out of bounds for array of dimension {ndim}")
    return norm


def _stable_softmax(x: np.ndarray, axis: int = -1) -> np.ndarray:
    x64 = np.asarray(x, dtype=np.float64)
    if x64.size == 0:
        return x64.copy()
    norm_axis = _normalize_axis(axis, x64.ndim)
    shifted = x64 - np.max(x64, axis=norm_axis, keepdims=True)
    # Handle all -inf rows cleanly without NaN
    all_neg_inf = np.all(np.isneginf(x64), axis=norm_axis, keepdims=True)
    shifted = np.where(all_neg_inf, -np.inf, shifted)
    exps = np.exp(shifted)
    sums = np.sum(exps, axis=norm_axis, keepdims=True)
    with np.errstate(divide="ignore", invalid="ignore"):
        out = np.where(sums > 0, exps / sums, 0.0)
    return out


def _get_input_arg(
    args: list[Any], kwargs: dict[str, Any], index: int, kwarg_names: tuple[str, ...]
) -> Any | None:
    for name in kwarg_names:
        if name in kwargs:
            return kwargs[name]
    if 0 <= index < len(args):
        return args[index]
    return None
