---
card_id: algo.max_sliding_window
slug: sliding-window-maximum
type: leetcode
title: "Sliding Window Maximum"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-239", "子串", "滑动窗口最大值", "sliding-window-maximum", "queue", "array", "sliding-window", "monotonic-queue", "heap-priority-queue", "range-minimum-maximum-query"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.subarray]
task_key: algo.max_sliding_window
entrypoint: max_sliding_window
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def max_sliding_window(nums, k):
      raise NotImplementedError
solution_code: |
  def max_sliding_window(nums, k):
      from collections import deque
      q = deque()
      out = []
      for i, x in enumerate(nums):
          while q and q[0] <= i - k:
              q.popleft()
          while q and nums[q[-1]] <= x:
              q.pop()
          q.append(i)
          if i >= k - 1:
              out.append(nums[q[0]])
      return out
fixtures:
  - id: lc_239_0
    name: "Input [5, 2, 4, 1, 3], 3"
    args: [[5, 2, 4, 1, 3], 3]
    expected: [5, 4, 4]
    comparator_id: exact_equal
  - id: lc_239_1
    name: "Input [-1, -2], 1"
    args: [[-1, -2], 1]
    expected: [-1, -2]
    comparator_id: exact_equal
  - id: lc_239_2
    name: "Input [1, 1], 2"
    args: [[1, 1], 2]
    expected: [1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.subarray
    title: "Sliding Window Maximum · correctness"
    criteria:
      - "Return the maximum of every consecutive block of k elements, from left to right. Assume 1 ≤ k ≤ len(nums)."
  - id: reasoning
    skill_id: algo.subarray
    title: Explain the invariant and cost
    criteria:
      - "Keep candidate indices in decreasing order of value. Expire the oldest at the front. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Sliding Window Maximum on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Keep candidate indices in decreasing order of value. Expire the oldest at the front."
---

# 239. Sliding Window Maximum

Return the maximum of every consecutive block of k elements, from left to right. Assume 1 ≤ k ≤ len(nums).

Implement `max_sliding_window(nums, k)`.

## Examples

- `[5, 2, 4, 1, 3], 3` → `[5, 4, 4]`
- `[-1, -2], 1` → `[-1, -2]`
