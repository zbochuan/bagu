---
card_id: algo.search_range
slug: find-first-and-last-position-of-element-in-sorted-array
type: leetcode
title: "Find First and Last Position of Element in Sorted Array"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-34", "二分查找", "在排序数组中查找元素的第一个和最后一个位置", "find-first-and-last-position-of-element-in-sorted-array", "array", "binary-search"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.binary_search]
task_key: algo.search_range
entrypoint: search_range
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def search_range(nums, target):
      raise NotImplementedError
solution_code: |
  def search_range(nums, target):
      from bisect import bisect_left, bisect_right
      l = bisect_left(nums, target)
      r = bisect_right(nums, target)
      return [l, r - 1] if l < r else [-1, -1]
fixtures:
  - id: lc_34_0
    name: "Input [1, 2, 2, 3], 2"
    args: [[1, 2, 2, 3], 2]
    expected: [1, 2]
    comparator_id: exact_equal
  - id: lc_34_1
    name: "Input [], 1"
    args: [[], 1]
    expected: [-1, -1]
    comparator_id: exact_equal
  - id: lc_34_2
    name: "Input [3], 3"
    args: [[3], 3]
    expected: [0, 0]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.binary_search
    title: "Find First and Last Position of Element in Sorted Array · correctness"
    criteria:
      - "Find the first and last indices of target in a sorted array with duplicates. Return [-1, -1] if absent. Aim for logarithmic time."
  - id: reasoning
    skill_id: algo.binary_search
    title: Explain the invariant and cost
    criteria:
      - "Locate the lower bound and the first strictly larger value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Find First and Last Position of Element in Sorted Array on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Locate the lower bound and the first strictly larger value."
---

# 34. Find First and Last Position of Element in Sorted Array

Find the first and last indices of target in a sorted array with duplicates. Return [-1, -1] if absent. Aim for logarithmic time.

Implement `search_range(nums, target)`.

## Examples

- `[1, 2, 2, 3], 2` → `[1, 2]`
- `[], 1` → `[-1, -1]`
