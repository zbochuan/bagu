---
card_id: algo.running_medians
slug: find-median-from-data-stream
type: leetcode
title: "Find Median from Data Stream"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-295", "堆", "数据流的中位数", "find-median-from-data-stream", "design", "two-pointers", "data-stream", "sorting", "heap-priority-queue"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.heap]
task_key: algo.running_medians
entrypoint: running_medians
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def running_medians(nums):
      raise NotImplementedError
solution_code: |
  def running_medians(nums):
      import heapq
      low, high, out = ([], [], [])
      for x in nums:
          heapq.heappush(high, -heapq.heappushpop(low, -x))
          if len(high) > len(low):
              heapq.heappush(low, -heapq.heappop(high))
          out.append(-low[0] if len(low) > len(high) else (high[0] - low[0]) / 2)
      return out
fixtures:
  - id: lc_295_0
    name: "Input [4, 1, 2]"
    args: [[4, 1, 2]]
    expected: [4, 2.5, 2]
    comparator_id: exact_equal
  - id: lc_295_1
    name: "Input [-1, -1]"
    args: [[-1, -1]]
    expected: [-1, -1.0]
    comparator_id: exact_equal
  - id: lc_295_2
    name: "Input [1, 4, 3, 2]"
    args: [[1, 4, 3, 2]]
    expected: [1, 2.5, 3, 2.5]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.heap
    title: "Find Median from Data Stream · correctness"
    criteria:
      - "Insert numbers one at a time. Return the median after each insertion, averaging the middle pair when the size is even."
  - id: reasoning
    skill_id: algo.heap
    title: Explain the invariant and cost
    criteria:
      - "Use a max heap below the median and a min heap above it. Balance their sizes. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Find Median from Data Stream on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Use a max heap below the median and a min heap above it. Balance their sizes."
---

# 295. Find Median from Data Stream

Insert numbers one at a time. Return the median after each insertion, averaging the middle pair when the size is even.

Implement `running_medians(nums)`.

## Examples

- `[4, 1, 2]` → `[4, 2.5, 2]`
- `[-1, -1]` → `[-1, -1.0]`
