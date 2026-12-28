"""Approved declarative comparators for the Bagu Python execution harness.

Security invariant (ADR-0006):
- Never execute arbitrary Python code, hooks, scripts, or expressions supplied
  by cards, fixtures, or comparator configs.
- Unknown comparator IDs or malformed comparator configs raise
  ComparatorConfigError, which execute.py maps to RUNNER_ERROR.
"""

from __future__ import annotations

from typing import Any, Callable

from comparison_utils import (
    reject_forbidden_keys,
    get_torch_module,
    get_torch_error,
    sanitize_for_json,
    ComparatorConfigError,
    ComparatorResult,
)

from value_comparators import (
    cmp_exact_equal,
    cmp_numeric_close,
    cmp_tensor_allclose,
    cmp_unordered_equal,
)

from attention_comparators import (
    cmp_attention_properties,
    cmp_softmax_properties,
)


ComparatorFn = Callable[[Any, Any, dict[str, Any], list[Any], dict[str, Any]], ComparatorResult]

APPROVED_COMPARATORS: dict[str, ComparatorFn] = {
    "exact_equal": cmp_exact_equal,
    "numeric_close": cmp_numeric_close,
    "tensor_allclose": cmp_tensor_allclose,
    "softmax_properties": cmp_softmax_properties,
    "attention_properties": cmp_attention_properties,
    "unordered_equal": cmp_unordered_equal,
}


def run_comparator(
    comparator_id: str,
    actual: Any,
    expected: Any,
    config: dict[str, Any] | None,
    args: list[Any],
    kwargs: dict[str, Any],
) -> ComparatorResult:
    if not isinstance(comparator_id, str) or comparator_id not in APPROVED_COMPARATORS:
        raise ComparatorConfigError(
            f"Unknown or unapproved comparator_id: {comparator_id!r}. "
            f"Allowed: {sorted(APPROVED_COMPARATORS.keys())}"
        )
    cfg = {} if config is None else config
    if not isinstance(cfg, dict):
        raise ComparatorConfigError("comparator_config must be an object/dict")
    reject_forbidden_keys(cfg, "comparator_config")
    return APPROVED_COMPARATORS[comparator_id](actual, expected, cfg, args, kwargs)
