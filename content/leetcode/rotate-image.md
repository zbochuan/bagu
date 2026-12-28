---
card_id: algo.rotate_image
slug: rotate-image
type: leetcode
title: "Rotate Image"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-48", "矩阵", "旋转图像", "rotate-image", "array", "math", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.matrix]
task_key: algo.rotate_image
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def rotate_image(matrix):
      raise NotImplementedError

  def run_case(matrix):
      rotate_image(matrix)
      return matrix
solution_code: |
  def rotate_image(matrix):
      matrix.reverse()
      for r in range(len(matrix)):
          for c in range(r):
              matrix[r][c], matrix[c][r] = (matrix[c][r], matrix[r][c])

  def run_case(matrix):
      rotate_image(matrix)
      return matrix
fixtures:
  - id: lc_48_0
    name: "Input [[1, 2], [3, 4]]"
    args: [[[1, 2], [3, 4]]]
    expected: [[3, 1], [4, 2]]
    comparator_id: exact_equal
  - id: lc_48_1
    name: "Input [[2]]"
    args: [[[2]]]
    expected: [[2]]
    comparator_id: exact_equal
  - id: lc_48_2
    name: "Input [[1, 2, 3], [4, 5, 6], [7, 8, 9]]"
    args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]]
    expected: [[7, 4, 1], [8, 5, 2], [9, 6, 3]]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.matrix
    title: "Rotate Image · correctness"
    criteria:
      - "Rotate a square matrix a quarter turn clockwise. Modify the input in place. Tests inspect the result."
  - id: reasoning
    skill_id: algo.matrix
    title: Explain the invariant and cost
    criteria:
      - "Think about transposing a matrix after reversing the order of rows. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Rotate Image on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Think about transposing a matrix after reversing the order of rows."
---

# 48. Rotate Image

Rotate a square matrix a quarter turn clockwise. Modify the input in place. Tests inspect the result.

Implement `rotate_image(matrix)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[[1, 2], [3, 4]]` → `[[3, 1], [4, 2]]`
- `[[2]]` → `[[2]]`
