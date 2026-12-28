---
card_id: algo.can_partition
slug: partition-equal-subset-sum
type: leetcode
title: "Partition Equal Subset Sum"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-416", "动态规划", "分割等和子集", "partition-equal-subset-sum", "array", "dynamic-programming", "knapsack-problem", "0-1-knapsack"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.can_partition
entrypoint: can_partition
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def can_partition(nums):
      raise NotImplementedError
solution_code: |
  def can_partition(nums):
      total = sum(nums)
      if total % 2:
          return False
      goal = total // 2
      ok = [True] + [False] * goal
      for x in nums:
          for i in range(goal, x - 1, -1):
              ok[i] |= ok[i - x]
      return ok[goal]
fixtures:
  - id: lc_416_0
    name: "Input [1, 5, 11, 5]"
    args: [[1, 5, 11, 5]]
    expected: true
    comparator_id: exact_equal
  - id: lc_416_1
    name: "Input [1, 2, 5]"
    args: [[1, 2, 5]]
    expected: false
    comparator_id: exact_equal
  - id: lc_416_2
    name: "Input [1, 2]"
    args: [[1, 2]]
    expected: false
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Partition Equal Subset Sum · correctness"
    criteria:
      - "Can the positive integers be divided into two disjoint groups with the same sum, using every element?"
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Aim for half the total. Update reachable sums in descending order to avoid reusing a value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Partition Equal Subset Sum on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Aim for half the total. Update reachable sums in descending order to avoid reusing a value."
---

# 416. Partition Equal Subset Sum

Can the positive integers be divided into two disjoint groups with the same sum, using every element?

Implement `can_partition(nums)`.

## Examples

- `[1, 5, 11, 5]` → `true`
- `[1, 2, 5]` → `false`
