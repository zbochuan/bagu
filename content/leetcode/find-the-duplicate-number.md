---
card_id: algo.find_duplicate
slug: find-the-duplicate-number
type: leetcode
title: "Find the Duplicate Number"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-287", "技巧", "寻找重复数", "find-the-duplicate-number", "bit-manipulation", "array", "two-pointers", "binary-search", "floyds-cycle-finding-algorithm", "pigeonhole-principle"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.techniques]
task_key: algo.find_duplicate
entrypoint: find_duplicate
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def find_duplicate(nums):
      raise NotImplementedError
solution_code: |
  def find_duplicate(nums):
      slow = fast = 0
      while True:
          slow = nums[slow]
          fast = nums[nums[fast]]
          if slow == fast:
              break
      slow = 0
      while slow != fast:
          slow = nums[slow]
          fast = nums[fast]
      return slow
fixtures:
  - id: lc_287_0
    name: "Input [1, 3, 4, 2, 2]"
    args: [[1, 3, 4, 2, 2]]
    expected: 2
    comparator_id: exact_equal
  - id: lc_287_1
    name: "Input [1, 1]"
    args: [[1, 1]]
    expected: 1
    comparator_id: exact_equal
  - id: lc_287_2
    name: "Input [3, 3, 3, 3]"
    args: [[3, 3, 3, 3]]
    expected: 3
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.techniques
    title: "Find the Duplicate Number · correctness"
    criteria:
      - "An array of length n+1 contains values from 1 to n. Only one distinct value repeats. Find it without changing the array and with constant extra space."
  - id: reasoning
    skill_id: algo.techniques
    title: Explain the invariant and cost
    criteria:
      - "Treat values as successors of indices. Find the cycle entry reached from zero. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Find the Duplicate Number on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Treat values as successors of indices. Find the cycle entry reached from zero."
---

# 287. Find the Duplicate Number

An array of length n+1 contains values from 1 to n. Only one distinct value repeats. Find it without changing the array and with constant extra space.

Implement `find_duplicate(nums)`.

## Examples

- `[1, 3, 4, 2, 2]` → `2`
- `[1, 1]` → `1`
