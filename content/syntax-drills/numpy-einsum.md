---
card_id: drill.numpy_einsum
slug: drill-numpy-einsum
type: syntax_drill
title: Batched Matmul with np.einsum
domain: ai_coding
difficulty: easy
tags: [syntax-drill, numpy, einsum, tensor-ops]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - numpy.einsum
task_key: drill.numpy_einsum
entrypoint: batched_matmul_einsum
time_budget_min: 3
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import numpy as np

  def batched_matmul_einsum(a, b):
      """Compute batched matrix multiplication (B, M, K) x (B, K, N) using np.einsum."""
      # TODO: One-liner using np.einsum
      raise NotImplementedError
solution_code: |
  import numpy as np

  def batched_matmul_einsum(a, b):
      return np.einsum("bmk,bkn->bmn", np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64))
fixtures:
  - id: einsum_basic
    name: 1x2x2 batched matmul
    kwargs:
      a: [[[1.0, 2.0], [3.0, 4.0]]]
      b: [[[5.0, 6.0], [7.0, 8.0]]]
    expected: [[[19.0, 22.0], [43.0, 50.0]]]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
rubric:
  - id: einsum_subscript
    skill_id: numpy.einsum
    required: true
    title: Correct einsum index equation
    criteria:
      - Contract inner dimension k while preserving batch axis b and output axes (m, n).
hints:
  - tier: key_api
    content: np.einsum("bmk,bkn->bmn", a, b)
---

# Batched Matmul with `np.einsum`

3-minute drill: implement batched matrix multiplication `(B, M, K) @ (B, K, N) -> (B, M, N)` using `np.einsum`.
