---
card_id: algo.num_squares
slug: perfect-squares
type: leetcode
title: "Perfect Squares"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-279", "动态规划", "完全平方数", "perfect-squares", "breadth-first-search", "math", "dynamic-programming", "knapsack-problem", "complete-knapsack"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.num_squares
entrypoint: num_squares
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def num_squares(n):
      raise NotImplementedError
solution_code: |
  def num_squares(n):
      from math import isqrt
      dp = [0]
      for x in range(1, n + 1):
          dp.append(1 + min((dp[x - i * i] for i in range(1, isqrt(x) + 1))))
      return dp[n]
fixtures:
  - id: lc_279_0
    name: "Input 12"
    args: [12]
    expected: 3
    comparator_id: exact_equal
  - id: lc_279_1
    name: "Input 16"
    args: [16]
    expected: 1
    comparator_id: exact_equal
  - id: lc_279_2
    name: "Input 13"
    args: [13]
    expected: 2
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Perfect Squares · correctness"
    criteria:
      - "Return the fewest positive perfect squares whose sum is n. Repetition is allowed."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Try each square no larger than the remaining total as the final choice. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Perfect Squares on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Try each square no larger than the remaining total as the final choice."
---

# 279. Perfect Squares

Return the fewest positive perfect squares whose sum is n. Repetition is allowed.

Implement `num_squares(n)`.

## Examples

- `12` → `3`
- `16` → `1`
