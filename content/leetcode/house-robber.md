---
card_id: algo.rob
slug: house-robber
type: leetcode
title: "House Robber"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-198", "动态规划", "打家劫舍", "house-robber", "array", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.rob
entrypoint: rob
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def rob(nums):
      raise NotImplementedError
solution_code: |
  def rob(nums):
      a = b = 0
      for x in nums:
          a, b = (b, max(b, a + x))
      return b
fixtures:
  - id: lc_198_0
    name: "Input [2, 5, 4, 1, 6]"
    args: [[2, 5, 4, 1, 6]]
    expected: 12
    comparator_id: exact_equal
  - id: lc_198_1
    name: "Input [7]"
    args: [[7]]
    expected: 7
    comparator_id: exact_equal
  - id: lc_198_2
    name: "Input [1, 2, 1, 2]"
    args: [[1, 2, 1, 2]]
    expected: 4
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "House Robber · correctness"
    criteria:
      - "Choose nonadjacent houses on a line to maximize the sum of their nonnegative values. Return that sum."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Compare skipping a house with taking it plus the optimum two steps back. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace House Robber on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Compare skipping a house with taking it plus the optimum two steps back."
---

# 198. House Robber

Choose nonadjacent houses on a line to maximize the sum of their nonnegative values. Return that sum.

Implement `rob(nums)`.

## Examples

- `[2, 5, 4, 1, 6]` → `12`
- `[7]` → `7`
