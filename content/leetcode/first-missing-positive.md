---
card_id: algo.first_missing_positive
slug: first-missing-positive
type: leetcode
title: "First Missing Positive"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-41", "普通数组", "缺失的第一个正数", "first-missing-positive", "array", "hash-table"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.array]
task_key: algo.first_missing_positive
entrypoint: first_missing_positive
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def first_missing_positive(nums):
      raise NotImplementedError
solution_code: |
  def first_missing_positive(nums):
      n = len(nums)
      for i in range(n):
          while 1 <= nums[i] <= n and nums[nums[i] - 1] != nums[i]:
              j = nums[i] - 1
              nums[i], nums[j] = (nums[j], nums[i])
      return next((i for i, x in enumerate(nums, 1) if x != i), n + 1)
fixtures:
  - id: lc_41_0
    name: "Input [3, 4, -1, 1]"
    args: [[3, 4, -1, 1]]
    expected: 2
    comparator_id: exact_equal
  - id: lc_41_1
    name: "Input [1, 1, 2]"
    args: [[1, 1, 2]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_41_2
    name: "Input [8]"
    args: [[8]]
    expected: 1
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.array
    title: "First Missing Positive · correctness"
    criteria:
      - "Find the smallest absent positive integer in linear time using constant auxiliary space. You may rearrange nums."
  - id: reasoning
    skill_id: algo.array
    title: Explain the invariant and cost
    criteria:
      - "Value x belongs at position x−1 if in range. Stop swapping if that position already contains x. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace First Missing Positive on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Value x belongs at position x−1 if in range. Stop swapping if that position already contains x."
---

# 41. First Missing Positive

Find the smallest absent positive integer in linear time using constant auxiliary space. You may rearrange nums.

Implement `first_missing_positive(nums)`.

## Examples

- `[3, 4, -1, 1]` → `2`
- `[1, 1, 2]` → `3`
