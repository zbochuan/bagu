---
card_id: algo.three_sum
slug: 3sum
type: leetcode
title: "3Sum"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-15", "双指针", "三数之和", "3sum", "array", "two-pointers", "sorting"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.two_pointers]
task_key: algo.three_sum
entrypoint: three_sum
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def three_sum(nums):
      raise NotImplementedError
solution_code: |
  def three_sum(nums):
      a = sorted(nums)
      out = []
      for i, x in enumerate(a):
          if i and x == a[i - 1]:
              continue
          l, r = (i + 1, len(a) - 1)
          while l < r:
              s = x + a[l] + a[r]
              if s < 0:
                  l += 1
              elif s > 0:
                  r -= 1
              else:
                  out.append([x, a[l], a[r]])
                  l += 1
                  while l < r and a[l] == a[l - 1]:
                      l += 1
      return out
fixtures:
  - id: lc_15_0
    name: "Input [-2, 0, 2, 1, 1]"
    args: [[-2, 0, 2, 1, 1]]
    expected: [[-2, 0, 2], [-2, 1, 1]]
    comparator_id: unordered_equal
  - id: lc_15_1
    name: "Input [0, 0, 0, 0]"
    args: [[0, 0, 0, 0]]
    expected: [[0, 0, 0]]
    comparator_id: unordered_equal
  - id: lc_15_2
    name: "Input [1, 2, 3]"
    args: [[1, 2, 3]]
    expected: []
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.two_pointers
    title: "3Sum · correctness"
    criteria:
      - "Return distinct triples of values summing to zero. Use each position at most once in a triple. Order is free."
  - id: reasoning
    skill_id: algo.two_pointers
    title: Explain the invariant and cost
    criteria:
      - "Fix the smallest value in sorted order, then scan inward while skipping duplicates. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace 3Sum on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Fix the smallest value in sorted order, then scan inward while skipping duplicates."
---

# 15. 3Sum

Return distinct triples of values summing to zero. Use each position at most once in a triple. Order is free.

Implement `three_sum(nums)`.

## Examples

- `[-2, 0, 2, 1, 1]` → `[[-2, 0, 2], [-2, 1, 1]]`
- `[0, 0, 0, 0]` → `[[0, 0, 0]]`
