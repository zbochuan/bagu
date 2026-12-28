---
card_id: algo.search_sorted_matrix
slug: search-a-2d-matrix-ii
type: leetcode
title: "Search a 2D Matrix II"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-240", "矩阵", "搜索二维矩阵 II", "search-a-2d-matrix-ii", "array", "binary-search", "divide-and-conquer", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.matrix]
task_key: algo.search_sorted_matrix
entrypoint: search_sorted_matrix
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def search_sorted_matrix(matrix, target):
      raise NotImplementedError
solution_code: |
  def search_sorted_matrix(matrix, target):
      r, c = (0, len(matrix[0]) - 1)
      while r < len(matrix) and c >= 0:
          x = matrix[r][c]
          if x == target:
              return True
          if x > target:
              c -= 1
          else:
              r += 1
      return False
fixtures:
  - id: lc_240_0
    name: "Input [[1, 4], [2, 5]], 2"
    args: [[[1, 4], [2, 5]], 2]
    expected: true
    comparator_id: exact_equal
  - id: lc_240_1
    name: "Input [[1, 4], [2, 5]], 3"
    args: [[[1, 4], [2, 5]], 3]
    expected: false
    comparator_id: exact_equal
  - id: lc_240_2
    name: "Input [[1]], 1"
    args: [[[1]], 1]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.matrix
    title: "Search a 2D Matrix II · correctness"
    criteria:
      - "Rows and columns each increase from left to right and top to bottom. Return whether target occurs. Rows may overlap in range."
  - id: reasoning
    skill_id: algo.matrix
    title: Explain the invariant and cost
    criteria:
      - "From the upper right corner a comparison eliminates one row or column. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Search a 2D Matrix II on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "From the upper right corner a comparison eliminates one row or column."
---

# 240. Search a 2D Matrix II

Rows and columns each increase from left to right and top to bottom. Return whether target occurs. Rows may overlap in range.

Implement `search_sorted_matrix(matrix, target)`.

## Examples

- `[[1, 4], [2, 5]], 2` → `true`
- `[[1, 4], [2, 5]], 3` → `false`
