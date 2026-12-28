---
card_id: algo.trap
slug: trapping-rain-water
type: leetcode
title: "Trapping Rain Water"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-42", "双指针", "接雨水", "trapping-rain-water", "stack", "array", "two-pointers", "dynamic-programming", "monotonic-stack"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.two_pointers]
task_key: algo.trap
entrypoint: trap
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def trap(height):
      raise NotImplementedError
solution_code: |
  def trap(height):
      l, r = (0, len(height) - 1)
      left = right = water = 0
      while l <= r:
          left = max(left, height[l])
          right = max(right, height[r])
          if left <= right:
              water += left - height[l]
              l += 1
          else:
              water += right - height[r]
              r -= 1
      return water
fixtures:
  - id: lc_42_0
    name: "Input [3, 0, 1, 0, 2]"
    args: [[3, 0, 1, 0, 2]]
    expected: 5
    comparator_id: exact_equal
  - id: lc_42_1
    name: "Input [1, 2, 3]"
    args: [[1, 2, 3]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_42_2
    name: "Input [2, 0, 2]"
    args: [[2, 0, 2]]
    expected: 2
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.two_pointers
    title: "Trapping Rain Water · correctness"
    criteria:
      - "Columns have unit width and nonnegative heights. Return the total water retained between them after rain."
  - id: reasoning
    skill_id: algo.two_pointers
    title: Explain the invariant and cost
    criteria:
      - "The lower of the two boundary maxima determines a safe side to settle. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Trapping Rain Water on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "The lower of the two boundary maxima determines a safe side to settle."
---

# 42. Trapping Rain Water

Columns have unit width and nonnegative heights. Return the total water retained between them after rain.

Implement `trap(height)`.

## Examples

- `[3, 0, 1, 0, 2]` → `5`
- `[1, 2, 3]` → `0`
