---
card_id: algo.find_min
slug: find-minimum-in-rotated-sorted-array
type: leetcode
title: "Find Minimum in Rotated Sorted Array"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-153", "二分查找", "寻找旋转排序数组中的最小值", "find-minimum-in-rotated-sorted-array", "array", "binary-search"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.binary_search]
task_key: algo.find_min
entrypoint: find_min
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def find_min(nums):
      raise NotImplementedError
solution_code: |
  def find_min(nums):
      l, r = (0, len(nums) - 1)
      while l < r:
          m = (l + r) // 2
          if nums[m] > nums[r]:
              l = m + 1
          else:
              r = m
      return nums[l]
fixtures:
  - id: lc_153_0
    name: "Input [4, 5, 6, 1, 2]"
    args: [[4, 5, 6, 1, 2]]
    expected: 1
    comparator_id: exact_equal
  - id: lc_153_1
    name: "Input [1, 3]"
    args: [[1, 3]]
    expected: 1
    comparator_id: exact_equal
  - id: lc_153_2
    name: "Input [9]"
    args: [[9]]
    expected: 9
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.binary_search
    title: "Find Minimum in Rotated Sorted Array · correctness"
    criteria:
      - "Return the smallest value of a nonempty rotated strictly increasing array in logarithmic time."
  - id: reasoning
    skill_id: algo.binary_search
    title: Explain the invariant and cost
    criteria:
      - "Compare the middle value to the right edge to locate the rotation point. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Find Minimum in Rotated Sorted Array on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Compare the middle value to the right edge to locate the rotation point."
---

# 153. Find Minimum in Rotated Sorted Array

Return the smallest value of a nonempty rotated strictly increasing array in logarithmic time.

Implement `find_min(nums)`.

## Examples

- `[4, 5, 6, 1, 2]` → `1`
- `[1, 3]` → `1`
