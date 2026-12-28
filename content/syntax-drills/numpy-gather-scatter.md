---
card_id: drill.numpy_gather_scatter
slug: drill-numpy-gather-scatter
type: syntax_drill
title: Row Gather & Scatter-Add with np.add.at
domain: ai_coding
difficulty: easy
tags: [syntax-drill, numpy, gather, scatter, indexing]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - numpy.indexing
task_key: drill.numpy_gather_scatter
entrypoint: gather_and_scatter_add
time_budget_min: 3
cheatsheet_refs:
  - cheatsheets/numpy-tensor-ops.md
starter_code: |
  import numpy as np

  def gather_and_scatter_add(table, col_indices, scatter_indices, scatter_values, num_bins):
      """Return (gathered, scattered) using row-wise gather and np.add.at."""
      # TODO:
      # 1. gathered[i] = table[i, col_indices[i]]
      # 2. scattered has length num_bins with scatter_values accumulated at scatter_indices
      raise NotImplementedError
solution_code: |
  import numpy as np

  def gather_and_scatter_add(table, col_indices, scatter_indices, scatter_values, num_bins):
      t = np.asarray(table, dtype=np.float64)
      ci = np.asarray(col_indices, dtype=np.int64)
      gathered = t[np.arange(t.shape[0]), ci]

      scattered = np.zeros(num_bins, dtype=np.float64)
      np.add.at(
          scattered,
          np.asarray(scatter_indices, dtype=np.int64),
          np.asarray(scatter_values, dtype=np.float64),
      )
      return {"gathered": gathered.tolist(), "scattered": scattered.tolist()}
fixtures:
  - id: gs_duplicate_scatter
    name: Gather row picks and scatter-add with duplicate indices
    kwargs:
      table:
        - [10.0, 20.0, 30.0]
        - [40.0, 50.0, 60.0]
        - [70.0, 80.0, 90.0]
      col_indices: [2, 0, 1]
      scatter_indices: [0, 2, 0, 3, 2]
      scatter_values: [1.0, 2.0, 3.0, 4.0, 5.0]
      num_bins: 4
    expected:
      gathered: [30.0, 40.0, 80.0]
      scattered: [4.0, 0.0, 7.0, 4.0]
    comparator_id: exact_equal
rubric:
  - id: add_at_dup
    skill_id: numpy.indexing
    required: true
    title: Avoid duplicate-index overwrite in scatter-add
    criteria:
      - Use np.add.at (not buffered += indexing) so duplicate scatter indices accumulate correctly.
hints:
  - tier: key_api
    content: t[np.arange(t.shape[0]), ci] and np.add.at(out, idx, vals).
---

# Row Gather & Scatter-Add with `np.add.at`

3-minute drill: return `{"gathered": ..., "scattered": ...}` where:
1. `gathered[i] = table[i, col_indices[i]]` as a list.
2. `scattered` is a list of length `num_bins` accumulating `scatter_values` at `scatter_indices` (handling duplicate indices!).
