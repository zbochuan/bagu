---
card_id: algo.set_zeroes
slug: set-matrix-zeroes
type: leetcode
title: "Set Matrix Zeroes"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-73", "矩阵", "矩阵置零", "set-matrix-zeroes", "array", "hash-table", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.matrix]
task_key: algo.set_zeroes
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def set_zeroes(matrix):
      raise NotImplementedError

  def run_case(matrix):
      set_zeroes(matrix)
      return matrix
solution_code: |
  def set_zeroes(matrix):
      first_row = 0 in matrix[0]
      first_col = any((row[0] == 0 for row in matrix))
      for r in range(1, len(matrix)):
          for c in range(1, len(matrix[0])):
              if matrix[r][c] == 0:
                  matrix[r][0] = matrix[0][c] = 0
      for r in range(1, len(matrix)):
          for c in range(1, len(matrix[0])):
              if matrix[r][0] == 0 or matrix[0][c] == 0:
                  matrix[r][c] = 0
      if first_row:
          matrix[0][:] = [0] * len(matrix[0])
      if first_col:
          for row in matrix:
              row[0] = 0

  def run_case(matrix):
      set_zeroes(matrix)
      return matrix
fixtures:
  - id: lc_73_0
    name: "Input [[1, 2, 3], [4, 0, 6]]"
    args: [[[1, 2, 3], [4, 0, 6]]]
    expected: [[1, 0, 3], [0, 0, 0]]
    comparator_id: exact_equal
  - id: lc_73_1
    name: "Input [[0, 1], [2, 3]]"
    args: [[[0, 1], [2, 3]]]
    expected: [[0, 0], [0, 3]]
    comparator_id: exact_equal
  - id: lc_73_2
    name: "Input [[1]]"
    args: [[[1]]]
    expected: [[1]]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.matrix
    title: "Set Matrix Zeroes · correctness"
    criteria:
      - "In a nonempty rectangular matrix, zero every row and column that originally contained a zero. Modify the input in place. Tests inspect the result."
  - id: reasoning
    skill_id: algo.matrix
    title: Explain the invariant and cost
    criteria:
      - "Store markers along the first row and column after saving their original zero flags. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Set Matrix Zeroes on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Store markers along the first row and column after saving their original zero flags."
---

# 73. Set Matrix Zeroes

In a nonempty rectangular matrix, zero every row and column that originally contained a zero. Modify the input in place. Tests inspect the result.

Implement `set_zeroes(matrix)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[[1, 2, 3], [4, 0, 6]]` → `[[1, 0, 3], [0, 0, 0]]`
- `[[0, 1], [2, 3]]` → `[[0, 0], [0, 3]]`
