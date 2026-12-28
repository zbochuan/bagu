---
card_id: algo.search_matrix
slug: search-a-2d-matrix
type: leetcode
title: "Search a 2D Matrix"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-74", "二分查找", "搜索二维矩阵", "search-a-2d-matrix", "array", "binary-search", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.binary_search]
task_key: algo.search_matrix
entrypoint: search_matrix
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def search_matrix(matrix, target):
      raise NotImplementedError
solution_code: |
  def search_matrix(matrix, target):
      n = len(matrix[0])
      l, r = (0, len(matrix) * n - 1)
      while l <= r:
          mid = (l + r) // 2
          x = matrix[mid // n][mid % n]
          if x == target:
              return True
          if x < target:
              l = mid + 1
          else:
              r = mid - 1
      return False
fixtures:
  - id: lc_74_0
    name: "Input [[1, 3], [5, 7]], 5"
    args: [[[1, 3], [5, 7]], 5]
    expected: true
    comparator_id: exact_equal
  - id: lc_74_1
    name: "Input [[1, 3], [5, 7]], 4"
    args: [[[1, 3], [5, 7]], 4]
    expected: false
    comparator_id: exact_equal
  - id: lc_74_2
    name: "Input [[3]], 3"
    args: [[[3]], 3]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.binary_search
    title: "Search a 2D Matrix · correctness"
    criteria:
      - "A rectangular matrix is sorted when read row by row as a single sequence. Test membership in logarithmic time."
  - id: reasoning
    skill_id: algo.binary_search
    title: Explain the invariant and cost
    criteria:
      - "Convert a flat midpoint into a row and column using the width. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Search a 2D Matrix on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Convert a flat midpoint into a row and column using the width."
---

# 74. Search a 2D Matrix

A rectangular matrix is sorted when read row by row as a single sequence. Test membership in logarithmic time.

Implement `search_matrix(matrix, target)`.

## Examples

- `[[1, 3], [5, 7]], 5` → `true`
- `[[1, 3], [5, 7]], 4` → `false`
