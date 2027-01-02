---
card_id: algo.two_sum
slug: two-sum
type: leetcode
title: "Two Sum"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-1", "哈希", "两数之和", "two-sum", "array", "hash-table"]
content_revision: 3
rubric_revision: 2
source: seed
skill_ids: [algo.hash, python.dicts_lookup]
task_key: algo.two_sum
entrypoint: two_sum
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def two_sum(nums, target):
      raise NotImplementedError
solution_code: |
  def two_sum(nums, target):
      seen = {}
      for i, x in enumerate(nums):
          if target - x in seen:
              return [seen[target - x], i]
          seen[x] = i
fixtures:
  - id: lc_1_0
    name: "Input [4, 8, 1, 6], 7"
    args: [[4, 8, 1, 6], 7]
    expected: [2, 3]
    comparator_id: unordered_equal
  - id: lc_1_1
    name: "Input [3, 3], 6"
    args: [[3, 3], 6]
    expected: [0, 1]
    comparator_id: unordered_equal
  - id: lc_1_2
    name: "Input [-2, 1, 5], 3"
    args: [[-2, 1, 5], 3]
    expected: [0, 2]
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.hash
    title: "Two Sum · correctness"
    criteria:
      - "Find two different indices whose values sum to target. There is one pair. Return both zero-based indices in either order."
  - id: reasoning
    skill_id: python.dicts_lookup
    title: Explain the invariant and cost
    criteria:
      - "Keep earlier positions keyed by value. Look for the complement before inserting the current value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For [3, 3] and target 6, how do you prevent the first 3 from matching itself? Explain the time and space costs of your check."
hints:
  - tier: intuition
    content: "Keep earlier positions keyed by value. Look for the complement before inserting the current value."
  - tier: key_api
    content: "Use a dictionary to map earlier values to their indices. Check for the complement (`target - value`) with `in` before inserting the current value."
  - tier: pseudocode
    content: |
      1. Start with an empty dictionary. Visit each value with its index.
      2. Look up its complement. If found, pair the saved index with the current index.
      3. Otherwise, store the current index under its value and continue.
      4. Trace two equal values that add up to the target. Why can only the second find the first?
---

# 1. Two Sum

Find two different indices whose values sum to target. There is one pair. Return both zero-based indices in either order.

Implement `two_sum(nums, target)`. Aim for linear time and be ready to explain how you keep the two positions distinct.

## Examples

- `[4, 8, 1, 6], 7` → `[2, 3]`
- `[3, 3], 6` → `[0, 1]`
