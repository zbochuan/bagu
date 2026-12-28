---
card_id: algo.search_rotated
slug: search-in-rotated-sorted-array
type: leetcode
title: "Search in Rotated Sorted Array"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-33", "二分查找", "搜索旋转排序数组", "search-in-rotated-sorted-array", "array", "binary-search"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.binary_search]
task_key: algo.search_rotated
entrypoint: search_rotated
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def search_rotated(nums, target):
      raise NotImplementedError
solution_code: |
  def search_rotated(nums, target):
      l, r = (0, len(nums) - 1)
      while l <= r:
          m = (l + r) // 2
          if nums[m] == target:
              return m
          if nums[l] <= nums[m]:
              if nums[l] <= target < nums[m]:
                  r = m - 1
              else:
                  l = m + 1
          elif nums[m] < target <= nums[r]:
              l = m + 1
          else:
              r = m - 1
      return -1
fixtures:
  - id: lc_33_0
    name: "Input [6, 7, 1, 3, 5], 3"
    args: [[6, 7, 1, 3, 5], 3]
    expected: 3
    comparator_id: exact_equal
  - id: lc_33_1
    name: "Input [2, 1], 4"
    args: [[2, 1], 4]
    expected: -1
    comparator_id: exact_equal
  - id: lc_33_2
    name: "Input [1, 2, 3], 1"
    args: [[1, 2, 3], 1]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.binary_search
    title: "Search in Rotated Sorted Array · correctness"
    criteria:
      - "Distinct increasing values were rotated by an unknown offset. Find the index of target or −1 in logarithmic time."
  - id: reasoning
    skill_id: algo.binary_search
    title: Explain the invariant and cost
    criteria:
      - "One half around the midpoint must be sorted. Test whether it contains the target range. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Search in Rotated Sorted Array on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "One half around the midpoint must be sorted. Test whether it contains the target range."
---

# 33. Search in Rotated Sorted Array

Distinct increasing values were rotated by an unknown offset. Find the index of target or −1 in logarithmic time.

Implement `search_rotated(nums, target)`.

## Examples

- `[6, 7, 1, 3, 5], 3` → `3`
- `[2, 1], 4` → `-1`
