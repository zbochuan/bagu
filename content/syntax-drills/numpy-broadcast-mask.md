---
card_id: drill.numpy_broadcast_mask
slug: drill-numpy-broadcast-mask
type: syntax_drill
title: Broadcast Key Padding Mask to 4D Scores
domain: ai_coding
difficulty: easy
tags: [syntax-drill, numpy, broadcasting, mask]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - tensor.mask_broadcast
task_key: drill.numpy_broadcast_mask
entrypoint: apply_key_padding_mask
time_budget_min: 3
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import numpy as np

  def apply_key_padding_mask(scores, key_mask, mask_value=-1e9):
      """Apply a (B, Sk) boolean key padding mask (True=keep) to (B, H, Sq, Sk) scores."""
      # TODO: Expand key_mask to (B, 1, 1, Sk) and mask with np.where
      raise NotImplementedError
solution_code: |
  import numpy as np

  def apply_key_padding_mask(scores, key_mask, mask_value=-1e9):
      s = np.asarray(scores, dtype=np.float64)
      m = np.asarray(key_mask, dtype=bool)[:, None, None, :]
      return np.where(m, s, mask_value)
fixtures:
  - id: bmask_4d
    name: Broadcast (2, 3) key mask onto (2, 2, 1, 3) scores
    kwargs:
      scores:
        - [[[1.0, 2.0, 3.0]], [[4.0, 5.0, 6.0]]]
        - [[[7.0, 8.0, 9.0]], [[10.0, 11.0, 12.0]]]
      key_mask:
        - [true, true, false]
        - [true, false, false]
      mask_value: -1000.0
    expected:
      - [[[1.0, 2.0, -1000.0]], [[4.0, 5.0, -1000.0]]]
      - [[[7.0, -1000.0, -1000.0]], [[10.0, -1000.0, -1000.0]]]
    comparator_id: tensor_allclose
    comparator_config:
      atol: 0.00001
      rtol: 0.00001
rubric:
  - id: key_axis_expand
    skill_id: tensor.mask_broadcast
    required: true
    title: Expand (B, Sk) to (B, 1, 1, Sk)
    criteria:
      - Align key_mask along the key axis Sk across all heads and queries using None/newaxis.
hints:
  - tier: key_api
    content: key_mask[:, None, None, :] and np.where(expanded_mask, scores, mask_value).
---

# Broadcast Key Padding Mask to 4D Scores

3-minute drill: given attention `scores` of shape `(B, H, Sq, Sk)` and a boolean `key_mask` of shape `(B, Sk)` (`True` = valid key, `False` = padding), return masked scores with invalid keys filled by `mask_value`.
