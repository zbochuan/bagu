---
card_id: algo.spiral_order
slug: spiral-matrix
type: leetcode
title: "Spiral Matrix"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-54", "矩阵", "螺旋矩阵", "spiral-matrix", "array", "matrix", "simulation"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.matrix]
task_key: algo.spiral_order
entrypoint: spiral_order
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def spiral_order(matrix):
      raise NotImplementedError
solution_code: |
  def spiral_order(matrix):
      top, left = (0, 0)
      bottom, right = (len(matrix) - 1, len(matrix[0]) - 1)
      out = []
      while top <= bottom and left <= right:
          out.extend(matrix[top][left:right + 1])
          top += 1
          for r in range(top, bottom + 1):
              out.append(matrix[r][right])
          right -= 1
          if top <= bottom:
              out.extend(reversed(matrix[bottom][left:right + 1]))
              bottom -= 1
          if left <= right:
              for r in range(bottom, top - 1, -1):
                  out.append(matrix[r][left])
              left += 1
      return out
fixtures:
  - id: lc_54_0
    name: "Input [[1, 2, 3], [4, 5, 6]]"
    args: [[[1, 2, 3], [4, 5, 6]]]
    expected: [1, 2, 3, 6, 5, 4]
    comparator_id: exact_equal
  - id: lc_54_1
    name: "Input [[1], [2]]"
    args: [[[1], [2]]]
    expected: [1, 2]
    comparator_id: exact_equal
  - id: lc_54_2
    name: "Input [[1, 2, 3], [4, 5, 6], [7, 8, 9]]"
    args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]]
    expected: [1, 2, 3, 6, 9, 8, 7, 4, 5]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.matrix
    title: "Spiral Matrix · correctness"
    criteria:
      - "Read a rectangular matrix clockwise from its top left, spiraling inward. Return the visited values."
  - id: reasoning
    skill_id: algo.matrix
    title: Explain the invariant and cost
    criteria:
      - "Peel four edges and check that a row or column still remains before the return trip. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Spiral Matrix on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Peel four edges and check that a row or column still remains before the return trip."
---

# 54. Spiral Matrix

Read a rectangular matrix clockwise from its top left, spiraling inward. Return the visited values.

Implement `spiral_order(matrix)`.

## Examples

- `[[1, 2, 3], [4, 5, 6]]` → `[1, 2, 3, 6, 5, 4]`
- `[[1], [2]]` → `[1, 2]`
