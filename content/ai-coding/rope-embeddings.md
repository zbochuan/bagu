---
card_id: rope.embeddings
slug: rope-embeddings
type: ai_coding
title: Rotary Position Embeddings (RoPE)
domain: transformers
difficulty: medium
tags: [rope, positional-encoding, transformers, numpy]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - positional.rope
  - numpy.broadcasting
task_key: rope.embeddings
entrypoint: apply_rope
time_budget_min: 18
cheatsheet_refs:
  - cheatsheets/transformer-math-shapes.md
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import numpy as np

  def apply_rope(x, positions, base=10000.0):
      """Apply Rotary Position Embeddings to consecutive (even, odd) pairs.

      Args:
          x: Tensor of shape (..., seq_len, head_dim) with even head_dim.
          positions: Integer positions of shape (..., seq_len).
          base: Frequency base (default 10000.0).
      """
      # TODO: Rotate pairs (x[..., 0::2], x[..., 1::2]) by position * inv_freq
      raise NotImplementedError
solution_code: |
  import numpy as np

  def apply_rope(x, positions, base=10000.0):
      x = np.asarray(x, dtype=np.float64)
      pos = np.asarray(positions, dtype=np.float64)
      d = x.shape[-1]
      half = d // 2
      inv_freq = 1.0 / (base ** (np.arange(0, half, dtype=np.float64) * 2.0 / d))
      angles = pos[..., None] * inv_freq
      cos = np.cos(angles)
      sin = np.sin(angles)
      x_even = x[..., 0::2]
      x_odd = x[..., 1::2]
      out = np.empty_like(x)
      out[..., 0::2] = x_even * cos - x_odd * sin
      out[..., 1::2] = x_even * sin + x_odd * cos
      return out
fixtures:
  - id: rope_2d_pos_0_1
    name: 2D tensor at positions [0, 1]
    kwargs:
      x:
        - [1.0, 0.0, 1.0, 0.0]
        - [1.0, 0.0, 1.0, 0.0]
      positions: [0, 1]
      base: 10000.0
    expected:
      - [1.0, 0.0, 1.0, 0.0]
      - [0.5403023, 0.841471, 0.99995, 0.0099998]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
  - id: rope_3d_batched
    name: 3D batched tensor at positions [[0, 3]]
    kwargs:
      x:
        - [[1.0, 2.0, -1.0, 0.5], [0.5, -1.0, 2.0, 1.5]]
      positions:
        - [0, 3]
      base: 10000.0
    expected:
      - [[1.0, 2.0, -1.0, 0.5], [-0.3538762, 1.0605525, 1.9541068, 1.5593161]]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
rubric:
  - id: inv_freq
    skill_id: positional.rope
    required: true
    title: Inverse frequency spectrum
    criteria:
      - Compute inv_freq_i = base^(-2i / d) for i = 0..d/2 - 1.
      - Compute angles via outer product positions[..., None] * inv_freq.
  - id: rotation
    skill_id: numpy.broadcasting
    required: true
    title: 2D pair rotation & norm preservation
    criteria:
      - Apply exact 2D rotation matrix to (x_even, x_odd) pairs without altering vector norm.
follow_up_prompts:
  - Why does (R_m q)^T (R_n k) depend only on the relative offset (n - m)?
  - How does RoPE extrapolate to longer contexts (e.g., NTK-aware scaling or YaRN)?
hints:
  - tier: intuition
    content: Pair consecutive elements (x_2i, x_{2i+1}) as 2D vectors and rotate each pair by angle m * base^(-2i/d).
  - tier: key_api
    content: Slice pairs with x[..., 0::2] and x[..., 1::2]; expand positions with pos[..., None].
  - tier: pseudocode
    content: |
      inv_freq = 1.0 / base ** (arange(0, d//2) * 2 / d)
      angles = pos[..., None] * inv_freq
      out[..., 0::2] = x_even * cos(angles) - x_odd * sin(angles)
      out[..., 1::2] = x_even * sin(angles) + x_odd * cos(angles)
---

# Rotary Position Embeddings (RoPE)

Implement **RoPE** for consecutive dimension pairs $(x_{2i}, x_{2i+1})$ at token positions `positions`:

$$\theta_i = \text{base}^{-2i/d}, \quad \phi_{m,i} = m \cdot \theta_i$$
$$\begin{aligned}
x'_{2i} &= x_{2i}\cos\phi_{m,i} - x_{2i+1}\sin\phi_{m,i} \\
x'_{2i+1} &= x_{2i}\sin\phi_{m,i} + x_{2i+1}\cos\phi_{m,i}
\end{aligned}$$

Notice position `0` acts as the identity transform and rotation preserves L2 norm.
