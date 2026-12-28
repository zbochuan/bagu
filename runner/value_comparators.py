from __future__ import annotations

import math
from typing import Any
import numpy as np

from comparison_utils import (
    ComparatorConfigError,
    ComparatorResult,
    _check_nan_inf_policy,
    _compute_error_stats,
    _normalize_axis,
    _to_array_with_meta,
    _validate_bool,
    _validate_non_negative_float,
    _validate_optional_int,
    _validate_optional_shape,
    is_torch_tensor,
    normalize_dtype_name,
    sanitize_for_json,
)


def _coerce_for_exact(value: Any, *, convert_tuples: bool) -> Any:
    if is_torch_tensor(value):
        return value.detach().cpu().tolist()
    if isinstance(value, np.ndarray):
        return value.tolist()
    if isinstance(value, np.bool_):
        return bool(value)
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        return float(value)
    if isinstance(value, tuple) and convert_tuples:
        return [_coerce_for_exact(v, convert_tuples=True) for v in value]
    if isinstance(value, list):
        return [_coerce_for_exact(v, convert_tuples=convert_tuples) for v in value]
    if isinstance(value, dict):
        return {k: _coerce_for_exact(v, convert_tuples=convert_tuples) for k, v in value.items()}
    return value


def _exact_diff(
    actual: Any,
    expected: Any,
    *,
    path: str,
    strict_bool: bool,
    equal_nan: bool,
) -> str | None:
    if strict_bool and (isinstance(actual, bool) != isinstance(expected, bool)):
        return f"{path}: type mismatch actual={type(actual).__name__}({actual!r}) != expected={type(expected).__name__}({expected!r})"

    if isinstance(actual, float) and isinstance(expected, float):
        if math.isnan(actual) and math.isnan(expected):
            return None if equal_nan else f"{path}: NaN != NaN"

    if isinstance(actual, list) and isinstance(expected, list):
        if len(actual) != len(expected):
            return f"{path}: length mismatch actual={len(actual)} != expected={len(expected)}"
        for idx, (a, e) in enumerate(zip(actual, expected)):
            diff = _exact_diff(a, e, path=f"{path}[{idx}]", strict_bool=strict_bool, equal_nan=equal_nan)
            if diff is not None:
                return diff
        return None

    if isinstance(actual, tuple) and isinstance(expected, tuple):
        if len(actual) != len(expected):
            return f"{path}: tuple length mismatch actual={len(actual)} != expected={len(expected)}"
        for idx, (a, e) in enumerate(zip(actual, expected)):
            diff = _exact_diff(a, e, path=f"{path}[{idx}]", strict_bool=strict_bool, equal_nan=equal_nan)
            if diff is not None:
                return diff
        return None

    if isinstance(actual, dict) and isinstance(expected, dict):
        a_keys = set(actual.keys())
        e_keys = set(expected.keys())
        if a_keys != e_keys:
            missing = sorted(map(str, e_keys - a_keys))[:5]
            extra = sorted(map(str, a_keys - e_keys))[:5]
            return f"{path}: dict keys mismatch missing={missing} extra={extra}"
        for k in actual:
            diff = _exact_diff(
                actual[k], expected[k], path=f"{path}.{k}", strict_bool=strict_bool, equal_nan=equal_nan
            )
            if diff is not None:
                return diff
        return None

    if type(actual) is not type(expected) and isinstance(actual, (list, tuple, dict, str, bytes)):
        return f"{path}: type mismatch actual={type(actual).__name__} != expected={type(expected).__name__}"
    if type(actual) is not type(expected) and isinstance(expected, (list, tuple, dict, str, bytes)):
        return f"{path}: type mismatch actual={type(actual).__name__} != expected={type(expected).__name__}"

    if actual != expected:
        return f"{path}: actual={sanitize_for_json(actual)!r} != expected={sanitize_for_json(expected)!r}"
    return None


def cmp_exact_equal(
    actual: Any,
    expected: Any,
    config: dict[str, Any],
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    convert_tuples = _validate_bool(config, "convert_tuples", True)
    strict_bool = _validate_bool(config, "strict_bool", True)
    equal_nan = _validate_bool(config, "equal_nan", False)

    a = _coerce_for_exact(actual, convert_tuples=convert_tuples)
    e = _coerce_for_exact(expected, convert_tuples=convert_tuples)

    diff = _exact_diff(a, e, path="$", strict_bool=strict_bool, equal_nan=equal_nan)
    if diff is not None:
        return ComparatorResult(passed=False, message=diff, details={"diff": sanitize_for_json(diff)})
    return ComparatorResult(passed=True, message="exact match")


def cmp_numeric_close(
    actual: Any,
    expected: Any,
    config: dict[str, Any],
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    atol = _validate_non_negative_float(config, "atol", 1e-5)
    rtol = _validate_non_negative_float(config, "rtol", 1e-5)
    equal_nan = _validate_bool(config, "equal_nan", False)
    allow_nan = _validate_bool(config, "allow_nan", equal_nan)
    allow_inf = _validate_bool(config, "allow_inf", False)

    if expected is None:
        raise ComparatorConfigError("numeric_close requires non-null 'expected' value")

    a_arr, a_dtype, _ = _to_array_with_meta(actual)
    e_arr, _, _ = _to_array_with_meta(expected)

    if a_arr.dtype.kind not in ("b", "i", "u", "f", "c"):
        return ComparatorResult(
            passed=False,
            message=f"actual is non-numeric dtype {a_dtype}",
            details={"actual_dtype": a_dtype},
        )
    if e_arr.dtype.kind not in ("b", "i", "u", "f", "c"):
        raise ComparatorConfigError(f"expected is non-numeric dtype {e_arr.dtype}")

    if a_arr.shape != e_arr.shape:
        return ComparatorResult(
            passed=False,
            message=f"shape mismatch: actual {list(a_arr.shape)} != expected {list(e_arr.shape)}",
            details={"actual_shape": list(a_arr.shape), "expected_shape": list(e_arr.shape)},
        )

    policy_fail = _check_nan_inf_policy(a_arr, allow_nan=allow_nan, allow_inf=allow_inf)
    if policy_fail is not None:
        return policy_fail

    ok, stats = _compute_error_stats(a_arr, e_arr, atol=atol, rtol=rtol, equal_nan=equal_nan)
    if not ok:
        return ComparatorResult(
            passed=False,
            message=f"numeric mismatch (max_abs_err={stats['max_abs_err']}, atol={atol}, rtol={rtol})",
            details=stats,
        )
    return ComparatorResult(passed=True, message="numeric close", details=stats)


def cmp_tensor_allclose(
    actual: Any,
    expected: Any,
    config: dict[str, Any],
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    atol = _validate_non_negative_float(config, "atol", 1e-5)
    rtol = _validate_non_negative_float(config, "rtol", 1e-5)
    equal_nan = _validate_bool(config, "equal_nan", False)
    finite_only = config.get("finite_only")
    if finite_only is not None and not isinstance(finite_only, bool):
        raise ComparatorConfigError("Config 'finite_only' must be a boolean")
    default_allow_nan = False if finite_only else equal_nan
    default_allow_inf = False if finite_only else False
    allow_nan = _validate_bool(config, "allow_nan", default_allow_nan)
    allow_inf = _validate_bool(config, "allow_inf", default_allow_inf)
    expected_shape = _validate_optional_shape(config, "shape")
    expected_dtype_raw = config.get("dtype")
    if expected_dtype_raw is not None and not isinstance(expected_dtype_raw, str):
        raise ComparatorConfigError("Config 'dtype' must be a string")
    expected_dtype = normalize_dtype_name(expected_dtype_raw) if expected_dtype_raw else None
    axis = _validate_optional_int(config, "axis", None)
    axis_sum_target = config.get("axis_sum")
    if axis_sum_target is not None and (isinstance(axis_sum_target, bool) or not isinstance(axis_sum_target, (int, float))):
        raise ComparatorConfigError("Config 'axis_sum' must be a number")
    non_negative = _validate_bool(config, "non_negative", False)
    require_torch = _validate_bool(config, "require_torch_tensor", False)
    require_numpy = _validate_bool(config, "require_ndarray", False)
    min_value = config.get("min_value")
    max_value = config.get("max_value")
    if min_value is not None and (isinstance(min_value, bool) or not isinstance(min_value, (int, float))):
        raise ComparatorConfigError("Config 'min_value' must be a number")
    if max_value is not None and (isinstance(max_value, bool) or not isinstance(max_value, (int, float))):
        raise ComparatorConfigError("Config 'max_value' must be a number")

    a_arr, a_dtype, a_backend = _to_array_with_meta(actual)

    if require_torch and a_backend != "torch":
        return ComparatorResult(
            passed=False,
            message=f"expected torch.Tensor, got {a_backend} ({type(actual).__name__})",
            details={"actual_backend": a_backend},
        )
    if require_numpy and a_backend != "numpy":
        return ComparatorResult(
            passed=False,
            message=f"expected numpy.ndarray, got {a_backend} ({type(actual).__name__})",
            details={"actual_backend": a_backend},
        )

    if a_arr.dtype.kind not in ("b", "i", "u", "f", "c"):
        return ComparatorResult(
            passed=False,
            message=f"output is not a numeric tensor (dtype={a_dtype})",
            details={"actual_dtype": a_dtype},
        )

    e_arr: np.ndarray | None = None
    if expected is not None:
        e_arr, e_dtype, _ = _to_array_with_meta(expected)
        if e_arr.dtype.kind not in ("b", "i", "u", "f", "c"):
            raise ComparatorConfigError(f"expected value is not numeric (dtype={e_dtype})")
        if expected_shape is None:
            expected_shape = tuple(e_arr.shape)

    details: dict[str, Any] = {
        "actual_shape": list(a_arr.shape),
        "actual_dtype": a_dtype,
        "actual_backend": a_backend,
    }
    if expected_shape is not None:
        details["expected_shape"] = list(expected_shape)
        if tuple(a_arr.shape) != expected_shape:
            return ComparatorResult(
                passed=False,
                message=f"shape mismatch: actual {list(a_arr.shape)} != expected {list(expected_shape)}",
                details=details,
            )

    if expected_dtype is not None:
        details["expected_dtype"] = expected_dtype
        if a_dtype != expected_dtype:
            return ComparatorResult(
                passed=False,
                message=f"dtype mismatch: actual {a_dtype} != expected {expected_dtype}",
                details=details,
            )

    policy_fail = _check_nan_inf_policy(a_arr, allow_nan=allow_nan, allow_inf=allow_inf)
    if policy_fail is not None:
        policy_fail.details.update(details)
        return policy_fail

    if a_arr.size > 0 and non_negative:
        min_v = float(np.min(a_arr))
        if min_v < -atol:
            details["min_value"] = sanitize_for_json(min_v)
            return ComparatorResult(
                passed=False,
                message=f"tensor has negative value {min_v} below -atol ({-atol})",
                details=details,
            )

    if a_arr.size > 0 and min_value is not None:
        min_v = float(np.min(a_arr))
        if min_v < float(min_value) - atol:
            details["min_value"] = sanitize_for_json(min_v)
            return ComparatorResult(
                passed=False,
                message=f"tensor min {min_v} < min_value {min_value}",
                details=details,
            )

    if a_arr.size > 0 and max_value is not None:
        max_v = float(np.max(a_arr))
        if max_v > float(max_value) + atol:
            details["max_value"] = sanitize_for_json(max_v)
            return ComparatorResult(
                passed=False,
                message=f"tensor max {max_v} > max_value {max_value}",
                details=details,
            )

    if axis is not None:
        norm_axis = _normalize_axis(axis, a_arr.ndim)
        details["axis"] = axis
        if axis_sum_target is not None:
            sums = np.sum(a_arr.astype(np.float64), axis=norm_axis)
            target = np.full_like(sums, float(axis_sum_target))
            sum_ok, sum_stats = _compute_error_stats(sums, target, atol=atol, rtol=rtol, equal_nan=False)
            details["axis_sum_max_abs_err"] = sum_stats["max_abs_err"]
            if not sum_ok:
                return ComparatorResult(
                    passed=False,
                    message=f"axis {axis} sum mismatch: expected {axis_sum_target}, max_abs_err={sum_stats['max_abs_err']}",
                    details=details,
                )

    if e_arr is not None:
        ok, stats = _compute_error_stats(a_arr, e_arr, atol=atol, rtol=rtol, equal_nan=equal_nan)
        details.update(stats)
        if not ok:
            return ComparatorResult(
                passed=False,
                message=f"tensor values mismatch (max_abs_err={stats['max_abs_err']}, atol={atol}, rtol={rtol})",
                details=details,
            )

    return ComparatorResult(passed=True, message="tensor allclose", details=details)


def _canonicalize_unordered(value: Any, *, inner_unordered: bool, case_sensitive: bool, deduplicate: bool) -> Any:
    if isinstance(value, str):
        return value if case_sensitive else value.lower()
    if isinstance(value, (bool, int, float)) or value is None:
        return value
    if is_torch_tensor(value):
        value = value.detach().cpu().tolist()
    elif isinstance(value, np.ndarray):
        value = value.tolist()
    elif isinstance(value, np.generic):
        value = value.item()

    if isinstance(value, dict):
        return {
            str(k if case_sensitive else k.lower()) if isinstance(k, str) else k: _canonicalize_unordered(
                v, inner_unordered=inner_unordered, case_sensitive=case_sensitive, deduplicate=deduplicate
            )
            for k, v in sorted(value.items(), key=lambda kv: _sort_key(kv[0]))
        }
    if isinstance(value, (list, tuple, set, frozenset)):
        items = [
            _canonicalize_unordered(v, inner_unordered=inner_unordered, case_sensitive=case_sensitive, deduplicate=deduplicate)
            for v in value
        ]
        if inner_unordered or isinstance(value, (set, frozenset)):
            items = sorted(items, key=_sort_key)
        if deduplicate:
            deduped: list[Any] = []
            seen: set[Any] = set()
            for item in items:
                k = _sort_key(item)
                if k not in seen:
                    seen.add(k)
                    deduped.append(item)
            items = deduped
        return items
    return value


def _sort_key(value: Any) -> tuple[int, Any]:
    if value is None:
        return (0, "")
    if isinstance(value, bool):
        return (1, int(value))
    if isinstance(value, (int, float)):
        if isinstance(value, float) and math.isnan(value):
            return (2, (1, 0))
        return (2, (0, float(value)))
    if isinstance(value, str):
        return (3, value)
    if isinstance(value, list):
        return (4, tuple(_sort_key(v) for v in value))
    if isinstance(value, tuple):
        return (5, tuple(_sort_key(v) for v in value))
    if isinstance(value, dict):
        return (6, tuple((_sort_key(k), _sort_key(v)) for k, v in sorted(value.items(), key=lambda kv: _sort_key(kv[0]))))
    return (7, repr(value))


def cmp_unordered_equal(
    actual: Any,
    expected: Any,
    config: dict[str, Any],
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    inner_unordered = _validate_bool(config, "inner_unordered", True)
    case_sensitive = _validate_bool(config, "case_sensitive", True)
    deduplicate = _validate_bool(config, "deduplicate", False)
    strict_bool = _validate_bool(config, "strict_bool", True)

    if not isinstance(actual, (list, tuple, set, frozenset)):
        return ComparatorResult(
            passed=False,
            message=f"unordered_equal expected a sequence/set, got {type(actual).__name__}",
        )
    if not isinstance(expected, (list, tuple, set, frozenset)):
        raise ComparatorConfigError(
            f"unordered_equal expected value must be a sequence/set, got {type(expected).__name__}"
        )

    a_items = [
        _canonicalize_unordered(v, inner_unordered=inner_unordered, case_sensitive=case_sensitive, deduplicate=deduplicate)
        for v in actual
    ]
    e_items = [
        _canonicalize_unordered(v, inner_unordered=inner_unordered, case_sensitive=case_sensitive, deduplicate=deduplicate)
        for v in expected
    ]
    a_sorted = sorted(a_items, key=_sort_key)
    e_sorted = sorted(e_items, key=_sort_key)

    if deduplicate:
        a_dedup: list[Any] = []
        seen_a: set[Any] = set()
        for item in a_sorted:
            k = _sort_key(item)
            if k not in seen_a:
                seen_a.add(k)
                a_dedup.append(item)
        e_dedup: list[Any] = []
        seen_e: set[Any] = set()
        for item in e_sorted:
            k = _sort_key(item)
            if k not in seen_e:
                seen_e.add(k)
                e_dedup.append(item)
        a_sorted, e_sorted = a_dedup, e_dedup

    diff = _exact_diff(a_sorted, e_sorted, path="$", strict_bool=strict_bool, equal_nan=False)
    if diff is not None:
        return ComparatorResult(
            passed=False,
            message=f"unordered collection mismatch: {diff}",
            details={
                "actual_len": len(a_sorted),
                "expected_len": len(e_sorted),
                "diff": sanitize_for_json(diff),
            },
        )
    return ComparatorResult(
        passed=True,
        message="unordered equal",
        details={"count": len(a_sorted)},
    )
