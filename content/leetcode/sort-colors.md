---
card_id: algo.sort_colors
slug: sort-colors
type: leetcode
title: "Sort Colors"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-75", "技巧", "颜色分类", "sort-colors", "array", "two-pointers", "bubble-sort", "sorting", "quicksort"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.techniques]
task_key: algo.sort_colors
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def sort_colors(nums):
      raise NotImplementedError

  def run_case(nums):
      sort_colors(nums)
      return nums
solution_code: |
  def sort_colors(nums):
      l = i = 0
      r = len(nums) - 1
      while i <= r:
          if nums[i] == 2:
              nums[r], nums[i] = (nums[i], nums[r])
              r -= 1
          else:
              if nums[i] == 0:
                  nums[l], nums[i] = (nums[i], nums[l])
                  l += 1
              i += 1

  def run_case(nums):
      sort_colors(nums)
      return nums
fixtures:
  - id: lc_75_0
    name: "Input [2, 1, 0, 2, 0]"
    args: [[2, 1, 0, 2, 0]]
    expected: [0, 0, 1, 2, 2]
    comparator_id: exact_equal
  - id: lc_75_1
    name: "Input [1]"
    args: [[1]]
    expected: [1]
    comparator_id: exact_equal
  - id: lc_75_2
    name: "Input [2, 0, 1]"
    args: [[2, 0, 1]]
    expected: [0, 1, 2]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.techniques
    title: "Sort Colors · correctness"
    criteria:
      - "Sort a list containing only 0, 1 and 2 in one pass with constant extra space. Modify the input in place. Tests inspect the result."
  - id: reasoning
    skill_id: algo.techniques
    title: Explain the invariant and cost
    criteria:
      - "Grow a region of zeros on the left and twos on the right. Recheck values swapped in from the right. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Sort Colors on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Grow a region of zeros on the left and twos on the right. Recheck values swapped in from the right."
---

# 75. Sort Colors

Sort a list containing only 0, 1 and 2 in one pass with constant extra space. Modify the input in place. Tests inspect the result.

Implement `sort_colors(nums)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[2, 1, 0, 2, 0]` → `[0, 0, 1, 2, 2]`
- `[1]` → `[1]`
