---
card_id: algo.largest_rectangle
slug: largest-rectangle-in-histogram
type: leetcode
title: "Largest Rectangle in Histogram"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-84", "栈", "柱状图中最大的矩形", "largest-rectangle-in-histogram", "stack", "array", "monotonic-stack", "range-minimum-maximum-query"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.stack]
task_key: algo.largest_rectangle
entrypoint: largest_rectangle
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def largest_rectangle(heights):
      raise NotImplementedError
solution_code: |
  def largest_rectangle(heights):
      stack = [-1]
      best = 0
      for i, h in enumerate(heights + [0]):
          while stack[-1] != -1 and heights[stack[-1]] > h:
              height = heights[stack.pop()]
              best = max(best, height * (i - stack[-1] - 1))
          stack.append(i)
      return best
fixtures:
  - id: lc_84_0
    name: "Input [2, 1, 5, 6, 2]"
    args: [[2, 1, 5, 6, 2]]
    expected: 10
    comparator_id: exact_equal
  - id: lc_84_1
    name: "Input [3, 3]"
    args: [[3, 3]]
    expected: 6
    comparator_id: exact_equal
  - id: lc_84_2
    name: "Input [0]"
    args: [[0]]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.stack
    title: "Largest Rectangle in Histogram · correctness"
    criteria:
      - "Find the largest rectangle fitting beneath adjacent unit-width histogram bars. Return its area."
  - id: reasoning
    skill_id: algo.stack
    title: Explain the invariant and cost
    criteria:
      - "Pop a height on meeting a shorter bar. The previous smaller bar sets the left boundary. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Largest Rectangle in Histogram on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Pop a height on meeting a shorter bar. The previous smaller bar sets the left boundary."
---

# 84. Largest Rectangle in Histogram

Find the largest rectangle fitting beneath adjacent unit-width histogram bars. Return its area.

Implement `largest_rectangle(heights)`.

## Examples

- `[2, 1, 5, 6, 2]` → `10`
- `[3, 3]` → `6`
