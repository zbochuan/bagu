---
card_id: kv_cache.attention
slug: kv-cache-attention
type: ai_coding
title: Single-Step Decode Attention with KV Cache
domain: transformers
difficulty: medium
tags: [kv-cache, inference, attention, numpy]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - inference.kv_cache
  - attention.scaling
task_key: kv_cache.attention
entrypoint: decode_attention_step
time_budget_min: 18
cheatsheet_refs:
  - cheatsheets/transformer-math-shapes.md
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import math
  import numpy as np

  def decode_attention_step(q_t, k_t, v_t, k_cache=None, v_cache=None):
      """Run one autoregressive decode step using a KV cache.

      Args:
          q_t, k_t, v_t: Current step tensors of shape (B, 1, D)
          k_cache, v_cache: Cached tensors of shape (B, T, D) or None

      Returns:
          Attention output of shape (B, 1, D) attending over [cache, current].
      """
      # TODO: Append k_t/v_t along sequence axis=1, then run scaled attention
      raise NotImplementedError
solution_code: |
  import math
  import numpy as np

  def decode_attention_step(q_t, k_t, v_t, k_cache=None, v_cache=None):
      q = np.asarray(q_t, dtype=np.float64)
      kt = np.asarray(k_t, dtype=np.float64)
      vt = np.asarray(v_t, dtype=np.float64)
      if k_cache is None or v_cache is None:
          new_k, new_v = kt, vt
      else:
          new_k = np.concatenate([np.asarray(k_cache, dtype=np.float64), kt], axis=1)
          new_v = np.concatenate([np.asarray(v_cache, dtype=np.float64), vt], axis=1)
      d_k = q.shape[-1]
      scores = np.matmul(q, np.swapaxes(new_k, -1, -2)) / math.sqrt(d_k)
      m = np.max(scores, axis=-1, keepdims=True)
      w = np.exp(scores - m)
      w = w / np.sum(w, axis=-1, keepdims=True)
      return np.matmul(w, new_v)
fixtures:
  - id: kv_with_existing_cache
    name: Decode step attending over cached prefix + current token
    kwargs:
      q_t: [[[1.0, 0.0, 1.0, 0.0]]]
      k_t: [[[0.0, 1.0, 0.0, 1.0]]]
      v_t: [[[1.0, 2.0, 3.0, 4.0]]]
      k_cache: [[[1.0, 0.0, 0.0, 1.0], [0.5, 0.5, 0.5, 0.5]]]
      v_cache: [[[0.0, 1.0, 0.0, 1.0], [2.0, 0.0, 1.0, 3.0]]]
    expected:
      - [[1.0, 0.8490448, 1.0817413, 2.4653931]]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
  - id: kv_empty_cache
    name: First decode step with empty cache (None)
    kwargs:
      q_t: [[[1.0, 2.0, -1.0, 0.0]]]
      k_t: [[[1.0, 0.0, 1.0, 2.0]]]
      v_t: [[[4.0, 3.0, 2.0, 1.0]]]
      k_cache: null
      v_cache: null
    expected:
      - [[4.0, 3.0, 2.0, 1.0]]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
rubric:
  - id: cache_append
    skill_id: inference.kv_cache
    required: true
    title: Append new K/V along sequence axis
    criteria:
      - Handle both initial None cache and existing (B, T, D) cache via concat on axis=1.
      - Explain why KV caching drops decode-step complexity from O(T^2) to O(T).
  - id: decode_attention
    skill_id: attention.scaling
    required: true
    title: Single-query scaled attention
    criteria:
      - Compute scaled dot-product attention between q_t (B, 1, D) and updated K/V (B, T+1, D) with stable softmax.
follow_up_prompts:
  - In production LLM serving, why is concatenating KV tensors every token slow? How does PagedAttention solve it?
  - Calculate the KV cache memory footprint for a 32-layer model, B=16, S=4096, 8 KV heads, d_h=128 in FP16.
hints:
  - tier: intuition
    content: During autoregressive decoding, we only compute Q, K, V for the newest token, append K/V to the cached history, and attend from the single query to all keys seen so far.
  - tier: key_api
    content: np.concatenate([k_cache, k_t], axis=1)
  - tier: pseudocode
    content: |
      new_k = kt if k_cache is None else concat([k_cache, kt], axis=1)
      new_v = vt if v_cache is None else concat([v_cache, vt], axis=1)
      scores = (q @ swapaxes(new_k, -1, -2)) / sqrt(d_k)
      return stable_softmax(scores, axis=-1) @ new_v
---

# Single-Step Decode Attention with KV Cache

Implement `decode_attention_step(q_t, k_t, v_t, k_cache=None, v_cache=None)` for one autoregressive decoding step.

- `q_t`, `k_t`, `v_t` have shape `(B, 1, D)`.
- `k_cache`, `v_cache` are either `None` (first step) or shape `(B, T, D)`.
- Return the attended output `(B, 1, D)` over the concatenated keys and values `[cache, current]`.
