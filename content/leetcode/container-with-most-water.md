---
card_id: algo.max_area
slug: container-with-most-water
type: leetcode
title: "Container With Most Water"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-11", "双指针", "盛最多水的容器", "container-with-most-water", "greedy", "array", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.two_pointers]
task_key: algo.max_area
entrypoint: max_area
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def max_area(height):
      raise NotImplementedError
solution_code: |
  def max_area(height):
      left, right = (0, len(height) - 1)
      best = 0
      while left < right:
          best = max(best, (right - left) * min(height[left], height[right]))
          if height[left] < height[right]:
              left += 1
          else:
              right -= 1
      return best
fixtures:
  - id: lc_11_0
    name: "Input [2, 6, 1, 5, 3]"
    args: [[2, 6, 1, 5, 3]]
    expected: 10
    comparator_id: exact_equal
  - id: lc_11_1
    name: "Input [1, 1]"
    args: [[1, 1]]
    expected: 1
    comparator_id: exact_equal
  - id: lc_11_2
    name: "Input [0, 1, 0]"
    args: [[0, 1, 0]]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.two_pointers
    title: "Container With Most Water · correctness"
    criteria:
      - "Each height describes a vertical wall at its index. Choose two walls to maximize their distance times the shorter height. Return that area."
  - id: reasoning
    skill_id: algo.two_pointers
    title: Explain the invariant and cost
    criteria:
      - "If you keep the shorter wall and reduce the width, can the area grow? Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Container With Most Water on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "If you keep the shorter wall and reduce the width, can the area grow?"
---

# 11. Container With Most Water

Each height describes a vertical wall at its index. Choose two walls to maximize their distance times the shorter height. Return that area.

Implement `max_area(height)`.

## Examples

- `[2, 6, 1, 5, 3]` → `10`
- `[1, 1]` → `1`
