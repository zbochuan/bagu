---
card_id: algo.unique_paths
slug: unique-paths
type: leetcode
title: "Unique Paths"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-62", "多维动态规划", "不同路径", "unique-paths", "math", "dynamic-programming", "combinatorics"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.multidimensional_dp]
task_key: algo.unique_paths
entrypoint: unique_paths
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def unique_paths(m, n):
      raise NotImplementedError
solution_code: |
  def unique_paths(m, n):
      row = [1] * n
      for _ in range(1, m):
          for j in range(1, n):
              row[j] += row[j - 1]
      return row[-1]
fixtures:
  - id: lc_62_0
    name: "Input 3, 4"
    args: [3, 4]
    expected: 10
    comparator_id: exact_equal
  - id: lc_62_1
    name: "Input 1, 5"
    args: [1, 5]
    expected: 1
    comparator_id: exact_equal
  - id: lc_62_2
    name: "Input 2, 2"
    args: [2, 2]
    expected: 2
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.multidimensional_dp
    title: "Unique Paths · correctness"
    criteria:
      - "Count routes from the top left to the bottom right of an m by n grid, moving only right or down."
  - id: reasoning
    skill_id: algo.multidimensional_dp
    title: Explain the invariant and cost
    criteria:
      - "At every interior cell add the number of routes from above and from the left. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Unique Paths on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "At every interior cell add the number of routes from above and from the left."
---

# 62. Unique Paths

Count routes from the top left to the bottom right of an m by n grid, moving only right or down.

Implement `unique_paths(m, n)`.

## Examples

- `3, 4` → `10`
- `1, 5` → `1`
