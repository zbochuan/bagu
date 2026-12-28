---
card_id: algo.climb_stairs
slug: climbing-stairs
type: leetcode
title: "Climbing Stairs"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-70", "动态规划", "爬楼梯", "climbing-stairs", "memoization", "math", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.climb_stairs
entrypoint: climb_stairs
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def climb_stairs(n):
      raise NotImplementedError
solution_code: |
  def climb_stairs(n):
      a, b = (1, 1)
      for _ in range(n):
          a, b = (b, a + b)
      return a
fixtures:
  - id: lc_70_0
    name: "Input 4"
    args: [4]
    expected: 5
    comparator_id: exact_equal
  - id: lc_70_1
    name: "Input 1"
    args: [1]
    expected: 1
    comparator_id: exact_equal
  - id: lc_70_2
    name: "Input 6"
    args: [6]
    expected: 13
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Climbing Stairs · correctness"
    criteria:
      - "Count ordered ways to climb n stairs using moves of size one or two."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Separate paths by their last step. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Climbing Stairs on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Separate paths by their last step."
---

# 70. Climbing Stairs

Count ordered ways to climb n stairs using moves of size one or two.

Implement `climb_stairs(n)`.

## Examples

- `4` → `5`
- `1` → `1`
