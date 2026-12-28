---
card_id: layernorm.forward
slug: layernorm-forward
type: ai_coding
title: Layer Normalization Forward Pass
domain: transformers
difficulty: easy
tags: [layernorm, normalization, numpy, transformers]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - normalization.layernorm
  - numpy.axis_reduction
task_key: layernorm.forward
entrypoint: layernorm_forward
time_budget_min: 12
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import numpy as np

  def layernorm_forward(x, gamma, beta, eps=1e-5):
      """Apply LayerNorm over the last dimension of x."""
      # TODO: Compute population mean/variance along axis=-1, normalize, scale & shift
      raise NotImplementedError
solution_code: |
  import numpy as np

  def layernorm_forward(x, gamma, beta, eps=1e-5):
      x = np.asarray(x, dtype=np.float64)
      gamma = np.asarray(gamma, dtype=np.float64)
      beta = np.asarray(beta, dtype=np.float64)
      mean = np.mean(x, axis=-1, keepdims=True)
      var = np.var(x, axis=-1, keepdims=True)
      return (x - mean) / np.sqrt(var + eps) * gamma + beta
fixtures:
  - id: ln_unit_affine
    name: Unit gamma and zero beta including constant row
    kwargs:
      x:
        - [1.0, 2.0, 3.0, 4.0]
        - [10.0, 10.0, 10.0, 10.0]
      gamma: [1.0, 1.0, 1.0, 1.0]
      beta: [0.0, 0.0, 0.0, 0.0]
      eps: 0.00001
    expected:
      - [-1.3416354, -0.4472118, 0.4472118, 1.3416354]
      - [0.0, 0.0, 0.0, 0.0]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
  - id: ln_affine_2d
    name: Non-trivial affine parameters (gamma, beta)
    kwargs:
      x:
        - [0.5, -1.5, 2.5, 4.5]
        - [-2.0, 0.0, 2.0, 4.0]
      gamma: [2.0, 0.5, 1.5, -1.0]
      beta: [0.1, -0.2, 0.3, 0.4]
      eps: 0.00001
    expected:
      - [-0.7944263, -0.8708197, 0.9708197, -0.9416394]
      - [-2.5832789, -0.4236066, 0.9708197, -0.9416394]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
  - id: ln_3d_tensor
    name: 3D input (B, S, D)
    kwargs:
      x:
        - [[1.0, 3.0], [5.0, 7.0]]
        - [[-3.0, 1.0], [0.0, 2.0]]
      gamma: [1.0, 2.0]
      beta: [0.5, -0.5]
      eps: 0.00001
    expected:
      - [[-0.499995, 1.49999], [-0.499995, 1.49999]]
      - [[-0.4999988, 1.4999975], [-0.499995, 1.49999]]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
rubric:
  - id: stats_axis
    skill_id: normalization.layernorm
    required: true
    title: Population variance over feature dimension
    criteria:
      - Compute mean and variance along axis=-1 with ddof=0 and keepdims=True.
      - Add eps inside the square root before dividing.
  - id: affine
    skill_id: numpy.axis_reduction
    required: true
    title: Affine broadcast
    criteria:
      - Broadcast gamma and beta of shape (D,) across arbitrary leading batch/sequence axes.
follow_up_prompts:
  - Why do Transformers use LayerNorm (or RMSNorm) instead of BatchNorm?
  - What does RMSNorm drop compared to LayerNorm, and why does it work well in modern LLMs?
hints:
  - tier: intuition
    content: Unlike BatchNorm, LayerNorm normalizes each token vector independently across its feature dimension.
  - tier: key_api
    content: np.mean(x, axis=-1, keepdims=True) and np.var(x, axis=-1, keepdims=True) (default ddof=0).
  - tier: pseudocode
    content: |
      mean = mean(x, axis=-1, keepdims=True)
      var = var(x, axis=-1, keepdims=True)
      return (x - mean) / sqrt(var + eps) * gamma + beta
---

# Layer Normalization Forward Pass

Implement the forward pass of **Layer Normalization** over the last dimension $D$ of an arbitrary-rank tensor `x`:

$$y = \frac{x - \mu}{\sqrt{\sigma^2 + \epsilon}} \odot \gamma + \beta$$

Use population variance ($\text{ddof} = 0$). Ensure `eps` prevents division by zero on constant rows.
