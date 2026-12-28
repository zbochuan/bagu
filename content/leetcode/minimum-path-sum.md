---
card_id: algo.min_path_sum
slug: minimum-path-sum
type: leetcode
title: "Minimum Path Sum"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-64", "多维动态规划", "最小路径和", "minimum-path-sum", "array", "dynamic-programming", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.multidimensional_dp]
task_key: algo.min_path_sum
entrypoint: min_path_sum
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def min_path_sum(grid):
      raise NotImplementedError
solution_code: |
  def min_path_sum(grid):
      dp = [float('inf')] * len(grid[0])
      dp[0] = 0
      for row in grid:
          for j, x in enumerate(row):
              dp[j] = x + min(dp[j], dp[j - 1] if j else float('inf'))
      return dp[-1]
fixtures:
  - id: lc_64_0
    name: "Input [[1, 5, 1], [2, 1, 2]]"
    args: [[[1, 5, 1], [2, 1, 2]]]
    expected: 6
    comparator_id: exact_equal
  - id: lc_64_1
    name: "Input [[4]]"
    args: [[[4]]]
    expected: 4
    comparator_id: exact_equal
  - id: lc_64_2
    name: "Input [[1], [3]]"
    args: [[[1], [3]]]
    expected: 4
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.multidimensional_dp
    title: "Minimum Path Sum · correctness"
    criteria:
      - "Find the minimum sum from top left to bottom right, counting both endpoints and taking only right or down steps."
  - id: reasoning
    skill_id: algo.multidimensional_dp
    title: Explain the invariant and cost
    criteria:
      - "Keep one row of costs. Choose the cheaper predecessor before adding the current value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Minimum Path Sum on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Keep one row of costs. Choose the cheaper predecessor before adding the current value."
---

# 64. Minimum Path Sum

Find the minimum sum from top left to bottom right, counting both endpoints and taking only right or down steps.

Implement `min_path_sum(grid)`.

## Examples

- `[[1, 5, 1], [2, 1, 2]]` → `6`
- `[[4]]` → `4`
