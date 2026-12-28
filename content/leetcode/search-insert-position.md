---
card_id: algo.search_insert
slug: search-insert-position
type: leetcode
title: "Search Insert Position"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-35", "二分查找", "搜索插入位置", "search-insert-position", "array", "binary-search"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.binary_search]
task_key: algo.search_insert
entrypoint: search_insert
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def search_insert(nums, target):
      raise NotImplementedError
solution_code: |
  def search_insert(nums, target):
      l, r = (0, len(nums))
      while l < r:
          m = (l + r) // 2
          if nums[m] < target:
              l = m + 1
          else:
              r = m
      return l
fixtures:
  - id: lc_35_0
    name: "Input [2, 4, 8], 5"
    args: [[2, 4, 8], 5]
    expected: 2
    comparator_id: exact_equal
  - id: lc_35_1
    name: "Input [1, 2], 3"
    args: [[1, 2], 3]
    expected: 2
    comparator_id: exact_equal
  - id: lc_35_2
    name: "Input [3, 4], 3"
    args: [[3, 4], 3]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.binary_search
    title: "Search Insert Position · correctness"
    criteria:
      - "In a strictly increasing array, return the index of target or its insertion point in logarithmic time."
  - id: reasoning
    skill_id: algo.binary_search
    title: Explain the invariant and cost
    criteria:
      - "Find the first position whose value is at least target. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Search Insert Position on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Find the first position whose value is at least target."
---

# 35. Search Insert Position

In a strictly increasing array, return the index of target or its insertion point in logarithmic time.

Implement `search_insert(nums, target)`.

## Examples

- `[2, 4, 8], 5` → `2`
- `[1, 2], 3` → `2`
