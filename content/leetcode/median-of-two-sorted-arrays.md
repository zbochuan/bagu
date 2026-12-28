---
card_id: algo.median_sorted
slug: median-of-two-sorted-arrays
type: leetcode
title: "Median of Two Sorted Arrays"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-4", "二分查找", "寻找两个正序数组的中位数", "median-of-two-sorted-arrays", "array", "binary-search", "divide-and-conquer"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.binary_search]
task_key: algo.median_sorted
entrypoint: median_sorted
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def median_sorted(a, b):
      raise NotImplementedError
solution_code: |
  def median_sorted(a, b):
      if len(a) > len(b):
          return median_sorted(b, a)
      m, n = (len(a), len(b))
      l, r = (0, m)
      while l <= r:
          i = (l + r) // 2
          j = (m + n + 1) // 2 - i
          x = a[i - 1] if i else -float('inf')
          y = b[j - 1] if j else -float('inf')
          u = a[i] if i < m else float('inf')
          v = b[j] if j < n else float('inf')
          if x > v:
              r = i - 1
          elif y > u:
              l = i + 1
          elif (m + n) % 2:
              return max(x, y)
          else:
              return (max(x, y) + min(u, v)) / 2
fixtures:
  - id: lc_4_0
    name: "Input [1, 4], [2, 5]"
    args: [[1, 4], [2, 5]]
    expected: 3.0
    comparator_id: exact_equal
  - id: lc_4_1
    name: "Input [], [3]"
    args: [[], [3]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_4_2
    name: "Input [1, 2, 3], [4, 5]"
    args: [[1, 2, 3], [4, 5]]
    expected: 3
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.binary_search
    title: "Median of Two Sorted Arrays · correctness"
    criteria:
      - "Return the median of the combined values of two sorted arrays. At least one is nonempty. Average the two central values for even length. Aim for logarithmic time."
  - id: reasoning
    skill_id: algo.binary_search
    title: Explain the invariant and cost
    criteria:
      - "Binary search a partition of the shorter array. Check both cross-boundary inequalities. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Median of Two Sorted Arrays on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Binary search a partition of the shorter array. Check both cross-boundary inequalities."
---

# 4. Median of Two Sorted Arrays

Return the median of the combined values of two sorted arrays. At least one is nonempty. Average the two central values for even length. Aim for logarithmic time.

Implement `median_sorted(a, b)`.

## Examples

- `[1, 4], [2, 5]` → `3.0`
- `[], [3]` → `3`
