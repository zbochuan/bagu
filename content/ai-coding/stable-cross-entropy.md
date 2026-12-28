---
card_id: cross_entropy.stable
slug: stable-cross-entropy
type: ai_coding
title: Stable Cross-Entropy Loss from Logits
domain: transformers
difficulty: easy
tags: [loss, cross-entropy, logsumexp, numerical-stability, numpy]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - numerical.stability
  - loss.cross_entropy
task_key: cross_entropy.stable
entrypoint: cross_entropy_stable
time_budget_min: 12
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
  - cheatsheets/transformer-math-shapes.md
starter_code: |
  import numpy as np

  def cross_entropy_stable(logits, targets):
      """Compute mean cross-entropy loss from raw logits and class indices.

      Args:
          logits: Array of shape (N, C)
          targets: Integer class indices of shape (N,)
      """
      # TODO: Use log-sum-exp trick without computing naive softmax + log
      raise NotImplementedError
solution_code: |
  import numpy as np

  def cross_entropy_stable(logits, targets):
      z = np.asarray(logits, dtype=np.float64)
      y = np.asarray(targets, dtype=np.int64)
      m = np.max(z, axis=-1, keepdims=True)
      lse = m + np.log(np.sum(np.exp(z - m), axis=-1, keepdims=True))
      target_logits = z[np.arange(z.shape[0]), y]
      return float(np.mean(lse.squeeze(-1) - target_logits))
fixtures:
  - id: ce_standard
    name: Standard 2-sample logits
    kwargs:
      logits:
        - [2.0, 1.0, 0.1]
        - [0.5, 2.5, -0.5]
      targets: [0, 1]
    expected: 0.293438
    comparator_id: numeric_close
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
  - id: ce_extreme_positive
    name: Extreme positive logits (overflow test)
    kwargs:
      logits:
        - [1000.0, 1001.0, 999.0]
        - [1002.0, 1000.0, 1000.0]
      targets: [1, 0]
    expected: 0.3235754
    comparator_id: numeric_close
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
  - id: ce_extreme_negative
    name: Extreme negative logits and uniform row
    kwargs:
      logits:
        - [-1000.0, -999.0, -1001.0]
        - [0.0, 0.0, 0.0]
      targets: [1, 2]
    expected: 0.7531091
    comparator_id: numeric_close
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
rubric:
  - id: logsumexp
    skill_id: numerical.stability
    required: true
    title: Fused log-sum-exp formulation
    criteria:
      - Compute loss directly as logsumexp(z) - z_y instead of -log(softmax(z)_y).
      - Subtract row max before exp() to prevent overflow and log(0).
  - id: gather
    skill_id: loss.cross_entropy
    required: true
    title: Target logit indexing
    criteria:
      - Gather target logits using paired row/target indexing z[np.arange(N), targets].
follow_up_prompts:
  - Why is log(softmax(x)) numerically inferior to logsumexp directly?
  - What is the gradient of cross-entropy loss with respect to the raw logits z?
hints:
  - tier: intuition
    content: Taking log(0) after softmax underflows produces -inf. Algebraically simplify -log(exp(z_y) / sum(exp(z_j))) to logsumexp(z) - z_y.
  - tier: key_api
    content: np.max(z, axis=-1, keepdims=True), z[np.arange(z.shape[0]), y].
  - tier: pseudocode
    content: |
      m = max(z, axis=-1, keepdims=True)
      lse = m + log(sum(exp(z - m), axis=-1, keepdims=True))
      return mean(lse.squeeze(-1) - z[arange(N), targets])
---

# Stable Cross-Entropy Loss from Logits

Implement `cross_entropy_stable(logits, targets)` returning the scalar mean cross-entropy loss over a batch of size `N`:

$$\mathcal{L} = \frac{1}{N} \sum_{n=1}^{N} \left(\text{logsumexp}(z_n) - z_{n, y_n}\right)$$

Do **not** compute `np.log(softmax(z))`, as extreme logits will produce `inf` or `NaN`.
