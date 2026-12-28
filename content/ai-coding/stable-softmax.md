---
card_id: softmax.stable
slug: stable-softmax
type: ai_coding
title: Numerically Stable Softmax
domain: transformers
difficulty: easy
tags: [softmax, numerical-stability, numpy, axis]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - numerical.stability
  - numpy.axis_reduction
task_key: softmax.stable
entrypoint: stable_softmax
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import numpy as np

  def stable_softmax(x, axis=-1):
      """Compute numerically stable softmax along the specified axis."""
      # TODO: Subtract max along axis with keepdims=True before exponentiating
      raise NotImplementedError
solution_code: |
  import numpy as np

  def stable_softmax(x, axis=-1):
      arr = np.asarray(x, dtype=np.float64)
      shifted = arr - np.max(arr, axis=axis, keepdims=True)
      exp_arr = np.exp(shifted)
      return exp_arr / np.sum(exp_arr, axis=axis, keepdims=True)
fixtures:
  - id: softmax_extreme_positive
    name: Extreme positive logits (overflow guard)
    seed: 0
    kwargs:
      x: [1000.0, 1001.0, 1002.0]
      axis: -1
    comparator_id: softmax_properties
    comparator_config:
      axis: -1
      atol: 0.00001
      rtol: 0.00001
      check_reference: true
  - id: softmax_extreme_negative
    name: Extreme negative logits (underflow guard)
    seed: 0
    kwargs:
      x: [-1000.0, -1001.0, -999.0]
      axis: -1
    comparator_id: softmax_properties
    comparator_config:
      axis: -1
      atol: 0.00001
      rtol: 0.00001
      check_reference: true
  - id: softmax_axis_0
    name: 2D matrix softmax along axis=0
    seed: 0
    kwargs:
      x:
        - [1.0, 2.0, 3.0]
        - [4.0, 5.0, 6.0]
      axis: 0
    comparator_id: softmax_properties
    comparator_config:
      axis: 0
      atol: 0.00001
      rtol: 0.00001
      check_reference: true
  - id: softmax_3d_random
    name: 3D tensor softmax along axis=1
    seed: 99
    kwargs:
      x:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 5, 4]
        dtype: float32
      axis: 1
    comparator_id: softmax_properties
    comparator_config:
      axis: 1
      atol: 0.00001
      rtol: 0.00001
      check_reference: true
rubric:
  - id: max_shift
    skill_id: numerical.stability
    required: true
    title: Shift invariance & overflow prevention
    criteria:
      - Subtract np.max(x, axis=axis, keepdims=True) before calling np.exp.
      - Prove or explain why subtracting a constant c leaves softmax outputs unchanged.
  - id: axis_handling
    skill_id: numpy.axis_reduction
    required: true
    title: Arbitrary axis reduction
    criteria:
      - Use keepdims=True for both max and sum reductions so broadcasting works on any axis.
follow_up_prompts:
  - Show mathematically why softmax(x - c) == softmax(x) for any constant c per slice.
  - What happens if an entire row is -inf (e.g., all tokens masked out)? How do you guard against NaN?
hints:
  - tier: intuition
    content: Naive np.exp(1000) overflows to inf, producing inf/inf = NaN. Subtracting the maximum value shifts the largest exponent to 0.
  - tier: key_api
    content: np.max(arr, axis=axis, keepdims=True) and np.sum(..., axis=axis, keepdims=True)
  - tier: pseudocode
    content: |
      shifted = arr - np.max(arr, axis=axis, keepdims=True)
      exps = np.exp(shifted)
      return exps / np.sum(exps, axis=axis, keepdims=True)
---

# Numerically Stable Softmax

Implement `stable_softmax(x, axis=-1)` in NumPy so that it handles extreme positive and negative logits without overflow (`inf`) or underflow (`0/0 = NaN`), and works cleanly along any positive or negative `axis`.

## Requirements

- Output probabilities must be non-negative, finite, and sum to `1.0` along `axis`.
- Must preserve the input shape.
- Must handle extreme values like `[1000.0, 1001.0, 1002.0]` and `[-1000.0, -1001.0, -999.0]`.
