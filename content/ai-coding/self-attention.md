---
card_id: attention.self
slug: self-attention
type: ai_coding
title: Scaled Dot-Product Self-Attention
domain: transformers
difficulty: medium
tags: [attention, transformer, numpy, broadcasting, masking]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - attention.scaling
  - tensor.mask_broadcast
  - numerical.stability
task_key: attention.self
entrypoint: scaled_dot_product_attention
time_budget_min: 20
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
  - cheatsheets/transformer-math-shapes.md
starter_code: |
  import math
  import numpy as np

  def scaled_dot_product_attention(q, k, v, mask=None):
      """Compute scaled dot-product attention in NumPy.

      Args:
          q: Query tensor of shape (..., seq_q, d_k)
          k: Key tensor of shape (..., seq_k, d_k)
          v: Value tensor of shape (..., seq_k, d_v)
          mask: Optional broadcastable boolean mask (True=keep, False=mask)
                or additive float mask (0.0=keep, -inf/-1e9=mask).

      Returns:
          (output, weights) where output has shape (..., seq_q, d_v)
          and weights has shape (..., seq_q, seq_k).
      """
      # TODO: Implement scaled dot-product attention
      raise NotImplementedError
solution_code: |
  import math
  import numpy as np

  def scaled_dot_product_attention(q, k, v, mask=None):
      q = np.asarray(q, dtype=np.float64)
      k = np.asarray(k, dtype=np.float64)
      v = np.asarray(v, dtype=np.float64)

      d_k = q.shape[-1]
      scores = np.matmul(q, np.swapaxes(k, -1, -2)) / math.sqrt(d_k)

      if mask is not None:
          mask_arr = np.asarray(mask)
          if mask_arr.dtype == np.bool_:
              scores = np.where(mask_arr, scores, -np.inf)
          else:
              scores = scores + mask_arr.astype(np.float64)

      max_scores = np.max(scores, axis=-1, keepdims=True)
      max_scores = np.where(np.isfinite(max_scores), max_scores, 0.0)
      exp_scores = np.exp(scores - max_scores)
      denom = np.sum(exp_scores, axis=-1, keepdims=True)
      weights = np.where(denom > 0.0, exp_scores / np.where(denom > 0.0, denom, 1.0), 0.0)
      output = np.matmul(weights, v)
      return output, weights
fixtures:
  - id: sdpa_basic_2d
    name: Basic 2D unmasked attention
    description: Verify scaled dot-product attention on simple 2D Q, K, V tensors.
    seed: 7
    kwargs:
      q:
        __bagu_tensor__: true
        generator: randn
        shape: [4, 8]
        dtype: float32
      k:
        __bagu_tensor__: true
        generator: randn
        shape: [6, 8]
        dtype: float32
      v:
        __bagu_tensor__: true
        generator: randn
        shape: [6, 5]
        dtype: float32
    comparator_id: attention_properties
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
      check_reference: true
  - id: sdpa_4d_causal_2d_mask
    name: 4D multi-head with broadcast 2D causal mask
    description: Causal boolean mask of shape (seq_q, seq_k) broadcast across batch and head axes.
    seed: 13
    kwargs:
      q:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 3, 4, 8]
        dtype: float32
      k:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 3, 4, 8]
        dtype: float32
      v:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 3, 4, 8]
        dtype: float32
      mask:
        __bagu_tensor__: true
        generator: causal_mask
        shape: [4, 4]
        dtype: bool
    comparator_id: attention_properties
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
      causal: true
      mask_shape: [4, 4]
      check_reference: true
  - id: sdpa_4d_key_padding_mask
    name: 4D multi-head with (B, 1, 1, Sk) key padding mask
    description: Align key padding mask along key axis across all heads and query positions.
    seed: 21
    kwargs:
      q:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 4, 3, 6]
        dtype: float32
      k:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 4, 5, 6]
        dtype: float32
      v:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 4, 5, 6]
        dtype: float32
      mask:
        __bagu_tensor__: true
        dtype: bool
        values:
          - [[[true, true, true, false, false]]]
          - [[[true, true, true, true, false]]]
    comparator_id: attention_properties
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
      mask_shape: [2, 1, 1, 5]
      check_reference: true
  - id: sdpa_3d_additive_mask
    name: 3D batched attention with additive float mask
    description: Additive mask broadcast across batch dimension.
    seed: 42
    kwargs:
      q:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 3, 4]
        dtype: float32
      k:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 3, 4]
        dtype: float32
      v:
        __bagu_tensor__: true
        generator: randn
        shape: [2, 3, 4]
        dtype: float32
      mask:
        __bagu_tensor__: true
        dtype: float32
        values:
          - [[0.0, -1000000000.0, -1000000000.0], [0.0, 0.0, -1000000000.0], [0.0, 0.0, 0.0]]
    comparator_id: attention_properties
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
      mask_shape: [1, 3, 3]
      check_reference: true
rubric:
  - id: scaling
    skill_id: attention.scaling
    required: true
    title: Dot-product scaling variance rationale
    description: Explain why attention logits are divided by sqrt(d_k).
    criteria:
      - Explain how dot-product variance grows with head dimension under independent, zero-mean, unit-variance components.
      - Relate scaling to softmax saturation and vanishing gradients.
  - id: mask
    skill_id: tensor.mask_broadcast
    required: true
    title: Mask broadcasting alignment
    description: Correctly broadcast both key padding and causal masks across batch, head, and query dimensions.
    criteria:
      - Align a key padding mask (B, 1, 1, Sk) with the key axis across all heads and queries.
      - Handle both boolean keep masks and additive float masks cleanly.
  - id: stability
    skill_id: numerical.stability
    required: false
    title: Numerically stable softmax
    description: Shift scores by row-wise max before exponentiation to prevent overflow.
    criteria:
      - Subtract max score along the last axis with keepdims=True before exp().
follow_up_prompts:
  - Why do we divide QK^T by sqrt(d_k) instead of d_k? Assume entries of q and k are i.i.d. with mean 0 and variance 1, and connect your answer to softmax saturation.
  - Suppose you have a key padding mask of shape (B, Sk) and a causal mask of shape (Sq, Sk). How do you reshape and combine them to broadcast cleanly over scores of shape (B, H, Sq, Sk)?
hints:
  - tier: intuition
    content: Compute pairwise similarity between queries and keys along the last dimension, scale down by sqrt(d_k) so variance stays near 1, mask invalid positions before softmax, then take the weighted average of values.
  - tier: key_api
    content: Use np.swapaxes(k, -1, -2), np.matmul(q, ...), np.where(mask, scores, -np.inf), and np.max(scores, axis=-1, keepdims=True).
  - tier: pseudocode
    content: |
      scores = (q @ swapaxes(k, -1, -2)) / sqrt(d_k)
      if bool mask: scores = where(mask, scores, -inf) else: scores += mask
      shifted = scores - max(scores, axis=-1, keepdims=True)
      weights = exp(shifted) / sum(exp(shifted), axis=-1, keepdims=True)
      return weights @ v, weights
---

# Scaled Dot-Product Self-Attention

Implement **Scaled Dot-Product Attention** in pure NumPy supporting arbitrary leading batch/head dimensions and broadcastable attention masks:

$$\text{Attention}(Q, K, V) = \text{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}} + M\right) V$$

## Requirements

1. Support 2D `(Sq, d_k)`, 3D `(B, Sq, d_k)`, and 4D `(B, H, Sq, d_k)` tensors.
2. Scale dot products by $1 / \sqrt{d_k}$ where $d_k$ is the last dimension of `q`/`k`.
3. Support optional `mask`:
   - **Boolean mask** (`True` = keep, `False` = mask out) of any shape broadcastable to `(..., Sq, Sk)`, e.g. `(Sq, Sk)` causal mask or `(B, 1, 1, Sk)` key padding mask.
   - **Additive float mask** (`0.0` = keep, large negative / `-inf` = mask out).
4. Compute a numerically stable softmax along the last axis (`axis=-1`).
5. Return `(output, weights)`.
