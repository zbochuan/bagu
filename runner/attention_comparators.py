from __future__ import annotations

import math
from typing import Any
import numpy as np

from comparison_utils import (
    ComparatorConfigError,
    ComparatorResult,
    _check_nan_inf_policy,
    _compute_error_stats,
    _get_input_arg,
    _normalize_axis,
    _stable_softmax,
    _to_array_with_meta,
    _validate_bool,
    _validate_non_negative_float,
    _validate_optional_int,
    _validate_optional_shape,
    normalize_dtype_name,
    sanitize_for_json,
)


def cmp_softmax_properties(
    actual: Any,
    expected: Any,
    config: dict[str, Any],
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    axis = _validate_optional_int(config, "axis", -1)
    assert axis is not None
    atol = _validate_non_negative_float(config, "atol", 1e-5)
    rtol = _validate_non_negative_float(config, "rtol", 1e-5)
    sum_atol = _validate_non_negative_float(config, "sum_atol", max(atol, 1e-5))
    sum_rtol = _validate_non_negative_float(config, "sum_rtol", rtol)
    allow_nan = _validate_bool(config, "allow_nan", False)
    allow_inf = _validate_bool(config, "allow_inf", False)
    check_reference = _validate_bool(config, "check_reference", True)
    check_non_negative = _validate_bool(config, "check_non_negative", True)
    check_at_most_one = _validate_bool(config, "check_at_most_one", True)
    expected_shape = _validate_optional_shape(config, "shape")
    expected_dtype_raw = config.get("dtype")
    if expected_dtype_raw is not None and not isinstance(expected_dtype_raw, str):
        raise ComparatorConfigError("Config 'dtype' must be a string")
    expected_dtype = normalize_dtype_name(expected_dtype_raw) if expected_dtype_raw else None
    input_arg_index = _validate_optional_int(config, "input_arg_index", 0)
    assert input_arg_index is not None
    input_kwarg_name = config.get("input_kwarg_name")
    if input_kwarg_name is not None and not isinstance(input_kwarg_name, str):
        raise ComparatorConfigError("Config 'input_kwarg_name' must be a string")

    a_arr, a_dtype, a_backend = _to_array_with_meta(actual)
    if a_arr.dtype.kind not in ("f", "i", "u"):
        return ComparatorResult(
            passed=False,
            message=f"softmax output must be numeric, got dtype {a_dtype}",
            details={"actual_dtype": a_dtype},
        )

    kw_names = (input_kwarg_name,) if input_kwarg_name else ("x", "logits", "scores", "input")
    raw_input = _get_input_arg(args, kwargs, input_arg_index, kw_names)
    input_arr: np.ndarray | None = None
    if raw_input is not None:
        input_arr, _, _ = _to_array_with_meta(raw_input)

    if expected_shape is None:
        if expected is not None:
            e_tmp, _, _ = _to_array_with_meta(expected)
            expected_shape = tuple(e_tmp.shape)
        elif input_arr is not None:
            expected_shape = tuple(input_arr.shape)

    details: dict[str, Any] = {
        "actual_shape": list(a_arr.shape),
        "actual_dtype": a_dtype,
        "actual_backend": a_backend,
        "axis": axis,
    }

    if expected_shape is not None:
        details["expected_shape"] = list(expected_shape)
        if tuple(a_arr.shape) != expected_shape:
            return ComparatorResult(
                passed=False,
                message=f"softmax shape mismatch: actual {list(a_arr.shape)} != expected {list(expected_shape)}",
                details=details,
            )

    if expected_dtype is not None:
        details["expected_dtype"] = expected_dtype
        if a_dtype != expected_dtype:
            return ComparatorResult(
                passed=False,
                message=f"softmax dtype mismatch: actual {a_dtype} != expected {expected_dtype}",
                details=details,
            )

    policy_fail = _check_nan_inf_policy(a_arr, allow_nan=allow_nan, allow_inf=allow_inf, label="softmax output")
    if policy_fail is not None:
        policy_fail.details.update(details)
        return policy_fail

    norm_axis = _normalize_axis(axis, a_arr.ndim)
    a64 = a_arr.astype(np.float64)

    if a64.size > 0:
        min_v = float(np.min(a64))
        max_v = float(np.max(a64))
        details["min_value"] = sanitize_for_json(min_v)
        details["max_value"] = sanitize_for_json(max_v)
        if check_non_negative and min_v < -atol:
            return ComparatorResult(
                passed=False,
                message=f"softmax output has negative value {min_v}",
                details=details,
            )
        if check_at_most_one and max_v > 1.0 + atol:
            return ComparatorResult(
                passed=False,
                message=f"softmax output exceeds 1.0 (max={max_v})",
                details=details,
            )

        sums = np.sum(a64, axis=norm_axis)
        ones = np.ones_like(sums)
        sum_ok, sum_stats = _compute_error_stats(sums, ones, atol=sum_atol, rtol=sum_rtol, equal_nan=False)
        details["axis_sum_max_abs_err"] = sum_stats["max_abs_err"]
        if not sum_ok:
            return ComparatorResult(
                passed=False,
                message=f"softmax does not sum to 1 along axis {axis} (max_abs_err={sum_stats['max_abs_err']})",
                details=details,
            )

    if check_reference:
        ref_arr: np.ndarray | None = None
        if expected is not None:
            ref_arr, _, _ = _to_array_with_meta(expected)
            details["reference_source"] = "expected"
        elif input_arr is not None:
            ref_arr = _stable_softmax(input_arr, axis=norm_axis)
            details["reference_source"] = "stable_reference"

        if ref_arr is not None:
            if tuple(ref_arr.shape) != tuple(a_arr.shape):
                return ComparatorResult(
                    passed=False,
                    message=f"softmax shape mismatch vs reference: {list(a_arr.shape)} != {list(ref_arr.shape)}",
                    details=details,
                )
            ok, stats = _compute_error_stats(a_arr, ref_arr, atol=atol, rtol=rtol, equal_nan=False)
            details.update(stats)
            if not ok:
                return ComparatorResult(
                    passed=False,
                    message=f"softmax values differ from reference (max_abs_err={stats['max_abs_err']}, atol={atol}, rtol={rtol})",
                    details=details,
                )

    return ComparatorResult(passed=True, message="softmax properties verified", details=details)


def _apply_mask(
    scores: np.ndarray,
    mask: np.ndarray,
    *,
    mask_kind: str,
    mask_value: float,
) -> np.ndarray:
    """Apply a broadcastable attention mask to scores (..., seq_q, seq_k)."""
    try:
        b_mask = np.broadcast_to(mask, scores.shape)
    except ValueError as exc:
        raise ComparatorConfigError(
            f"Attention mask shape {list(mask.shape)} is not broadcastable to scores shape {list(scores.shape)}: {exc}"
        ) from exc

    kind = mask_kind.lower()
    if kind == "auto":
        kind = "boolean_keep" if b_mask.dtype == np.bool_ else "additive"

    if kind == "additive":
        return scores + b_mask.astype(np.float64)
    if kind == "boolean_keep":
        return np.where(b_mask.astype(bool), scores, mask_value)
    if kind == "boolean_mask":
        return np.where(b_mask.astype(bool), mask_value, scores)
    if kind == "numeric_keep":
        return np.where(b_mask != 0, scores, mask_value)
    raise ComparatorConfigError(f"Unsupported mask_kind {mask_kind!r}")


def _reference_attention(
    q: np.ndarray,
    k: np.ndarray,
    v: np.ndarray,
    *,
    mask: np.ndarray | None = None,
    causal: bool = False,
    use_scale: bool = True,
    scale: float | None = None,
    mask_kind: str = "auto",
    mask_value: float = -np.inf,
) -> tuple[np.ndarray, np.ndarray]:
    q64 = np.asarray(q, dtype=np.float64)
    k64 = np.asarray(k, dtype=np.float64)
    v64 = np.asarray(v, dtype=np.float64)
    if q64.ndim < 2 or k64.ndim < 2 or v64.ndim < 2:
        raise ComparatorConfigError("Q, K, V must be at least 2-D tensors")

    d_k = k64.shape[-1]
    if q64.shape[-1] != d_k:
        raise ComparatorConfigError(f"Q last dim {q64.shape[-1]} != K last dim {d_k}")
    if k64.shape[-2] != v64.shape[-2]:
        raise ComparatorConfigError(f"K seq dim {k64.shape[-2]} != V seq dim {v64.shape[-2]}")

    scores = np.matmul(q64, np.swapaxes(k64, -1, -2))
    if scale is not None:
        scores = scores * float(scale)
    elif use_scale:
        scores = scores / math.sqrt(float(d_k))

    if causal:
        seq_q, seq_k = scores.shape[-2], scores.shape[-1]
        causal_mask = np.triu(np.ones((seq_q, seq_k), dtype=bool), k=1)
        scores = np.where(causal_mask, mask_value, scores)

    if mask is not None:
        scores = _apply_mask(scores, mask, mask_kind=mask_kind, mask_value=mask_value)

    weights = _stable_softmax(scores, axis=-1)
    output = np.matmul(weights, v64)
    return output, weights


def cmp_attention_properties(
    actual: Any,
    expected: Any,
    config: dict[str, Any],
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    atol = _validate_non_negative_float(config, "atol", 1e-5)
    rtol = _validate_non_negative_float(config, "rtol", 1e-5)
    allow_nan = _validate_bool(config, "allow_nan", False)
    allow_inf = _validate_bool(config, "allow_inf", False)
    causal = _validate_bool(config, "causal", False)
    use_scale = _validate_bool(config, "use_scale", True)
    check_reference = _validate_bool(config, "check_reference", True)
    return_weights = _validate_bool(config, "return_weights", False)
    scale_raw = config.get("scale")
    if scale_raw is not None and (isinstance(scale_raw, bool) or not isinstance(scale_raw, (int, float))):
        raise ComparatorConfigError("Config 'scale' must be a number")
    mask_kind = config.get("mask_kind", "auto")
    if not isinstance(mask_kind, str):
        raise ComparatorConfigError("Config 'mask_kind' must be a string")
    expected_shape = _validate_optional_shape(config, "shape")
    expected_dtype_raw = config.get("dtype")
    if expected_dtype_raw is not None and not isinstance(expected_dtype_raw, str):
        raise ComparatorConfigError("Config 'dtype' must be a string")
    expected_dtype = normalize_dtype_name(expected_dtype_raw) if expected_dtype_raw else None

    actual_weights: Any = None
    actual_out = actual
    if return_weights:
        if not isinstance(actual, (tuple, list)) or len(actual) != 2:
            return ComparatorResult(
                passed=False,
                message="expected (output, weights) pair when return_weights=true",
            )
        actual_out, actual_weights = actual[0], actual[1]
    elif isinstance(actual, tuple) and len(actual) == 2:
        # Support functions that naturally return (output, weights) when not suppressed.
        actual_out, actual_weights = actual[0], actual[1]

    a_arr, a_dtype, a_backend = _to_array_with_meta(actual_out)
    if a_arr.dtype.kind not in ("f", "i", "u"):
        return ComparatorResult(
            passed=False,
            message=f"attention output must be numeric, got dtype {a_dtype}",
            details={"actual_dtype": a_dtype},
        )

    raw_q = _get_input_arg(args, kwargs, 0, ("q", "query", "Q"))
    raw_k = _get_input_arg(args, kwargs, 1, ("k", "key", "K"))
    raw_v = _get_input_arg(args, kwargs, 2, ("v", "value", "V"))
    raw_mask = config.get("mask")
    if raw_mask is None:
        raw_mask = _get_input_arg(args, kwargs, 3, ("mask", "attn_mask", "attention_mask"))

    mask_arr: np.ndarray | None = None
    if raw_mask is not None:
        mask_arr, _, _ = _to_array_with_meta(raw_mask)

    ref_out: np.ndarray | None = None
    ref_weights: np.ndarray | None = None
    ref_source: str | None = None

    if expected is not None:
        ref_out, _, _ = _to_array_with_meta(expected)
        ref_source = "expected"
        if expected_shape is None:
            expected_shape = tuple(ref_out.shape)
    elif check_reference and raw_q is not None and raw_k is not None and raw_v is not None:
        q_arr, _, _ = _to_array_with_meta(raw_q)
        k_arr, _, _ = _to_array_with_meta(raw_k)
        v_arr, _, _ = _to_array_with_meta(raw_v)
        ref_out, ref_weights = _reference_attention(
            q_arr,
            k_arr,
            v_arr,
            mask=mask_arr,
            causal=causal,
            use_scale=use_scale,
            scale=float(scale_raw) if scale_raw is not None else None,
            mask_kind=mask_kind,
        )
        ref_source = "reference_sdpa"
        if expected_shape is None:
            expected_shape = tuple(ref_out.shape)

    details: dict[str, Any] = {
        "actual_shape": list(a_arr.shape),
        "actual_dtype": a_dtype,
        "actual_backend": a_backend,
        "causal": causal,
    }
    if mask_arr is not None:
        details["mask_shape"] = list(mask_arr.shape)
        details["mask_dtype"] = normalize_dtype_name(mask_arr.dtype)
        details["mask_kind"] = mask_kind
    if ref_source:
        details["reference_source"] = ref_source

    if expected_shape is not None:
        details["expected_shape"] = list(expected_shape)
        if tuple(a_arr.shape) != expected_shape:
            return ComparatorResult(
                passed=False,
                message=f"attention output shape mismatch: actual {list(a_arr.shape)} != expected {list(expected_shape)}",
                details=details,
            )

    if expected_dtype is not None:
        details["expected_dtype"] = expected_dtype
        if a_dtype != expected_dtype:
            return ComparatorResult(
                passed=False,
                message=f"attention output dtype mismatch: actual {a_dtype} != expected {expected_dtype}",
                details=details,
            )

    policy_fail = _check_nan_inf_policy(a_arr, allow_nan=allow_nan, allow_inf=allow_inf, label="attention output")
    if policy_fail is not None:
        policy_fail.details.update(details)
        return policy_fail

    if actual_weights is not None:
        w_arr, w_dtype, _ = _to_array_with_meta(actual_weights)
        details["weights_shape"] = list(w_arr.shape)
        details["weights_dtype"] = w_dtype
        w_policy_fail = _check_nan_inf_policy(w_arr, allow_nan=allow_nan, allow_inf=allow_inf, label="attention weights")
        if w_policy_fail is not None:
            w_policy_fail.details.update(details)
            return w_policy_fail
        w64 = w_arr.astype(np.float64)
        if w64.size > 0:
            if float(np.min(w64)) < -atol:
                return ComparatorResult(
                    passed=False,
                    message=f"attention weights contain negative value {float(np.min(w64))}",
                    details=details,
                )
            w_sums = np.sum(w64, axis=-1)
            # Rows that are fully masked may sum to 0 or 1; compare to ref_weights if available.
            if ref_weights is not None:
                if tuple(w_arr.shape) != tuple(ref_weights.shape):
                    return ComparatorResult(
                        passed=False,
                        message=f"attention weights shape mismatch: {list(w_arr.shape)} != {list(ref_weights.shape)}",
                        details=details,
                    )
                w_ok, w_stats = _compute_error_stats(w_arr, ref_weights, atol=atol, rtol=rtol, equal_nan=False)
                details["weights_max_abs_err"] = w_stats["max_abs_err"]
                if not w_ok:
                    return ComparatorResult(
                        passed=False,
                        message=f"attention weights mismatch reference (max_abs_err={w_stats['max_abs_err']})",
                        details=details,
                    )
            else:
                sum_ok, sum_stats = _compute_error_stats(w_sums, np.ones_like(w_sums), atol=max(atol, 1e-5), rtol=rtol, equal_nan=False)
                details["weights_sum_max_abs_err"] = sum_stats["max_abs_err"]
                if not sum_ok:
                    return ComparatorResult(
                        passed=False,
                        message=f"attention weights do not sum to 1 (max_abs_err={sum_stats['max_abs_err']})",
                        details=details,
                    )

    if check_reference and ref_out is not None:
        ok, stats = _compute_error_stats(a_arr, ref_out, atol=atol, rtol=rtol, equal_nan=False)
        details.update(stats)
        if not ok:
            return ComparatorResult(
                passed=False,
                message=f"attention output mismatch reference (max_abs_err={stats['max_abs_err']}, atol={atol}, rtol={rtol})",
                details=details,
            )

    return ComparatorResult(passed=True, message="attention properties verified", details=details)
