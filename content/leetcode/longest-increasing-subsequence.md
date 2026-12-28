---
card_id: algo.length_of_lis
slug: longest-increasing-subsequence
type: leetcode
title: "Longest Increasing Subsequence"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-300", "动态规划", "最长递增子序列", "longest-increasing-subsequence", "array", "binary-search", "dynamic-programming", "longest-increasing-subsequence"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.length_of_lis
entrypoint: length_of_lis
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def length_of_lis(nums):
      raise NotImplementedError
solution_code: |
  def length_of_lis(nums):
      from bisect import bisect_left
      tails = []
      for x in nums:
          i = bisect_left(tails, x)
          if i == len(tails):
              tails.append(x)
          else:
              tails[i] = x
      return len(tails)
fixtures:
  - id: lc_300_0
    name: "Input [4, 2, 6, 3, 5]"
    args: [[4, 2, 6, 3, 5]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_300_1
    name: "Input [2, 2, 2]"
    args: [[2, 2, 2]]
    expected: 1
    comparator_id: exact_equal
  - id: lc_300_2
    name: "Input [1, 2, 3]"
    args: [[1, 2, 3]]
    expected: 3
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Longest Increasing Subsequence · correctness"
    criteria:
      - "Return the length of the longest strictly increasing subsequence. You may skip elements."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Keep the smallest possible ending value for each length. Replace the first tail at least as large as the next value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Longest Increasing Subsequence on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Keep the smallest possible ending value for each length. Replace the first tail at least as large as the next value."
---

# 300. Longest Increasing Subsequence

Return the length of the longest strictly increasing subsequence. You may skip elements.

Implement `length_of_lis(nums)`.

## Examples

- `[4, 2, 6, 3, 5]` → `3`
- `[2, 2, 2]` → `1`
