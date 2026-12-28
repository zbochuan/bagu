---
card_id: algo.kth_largest
slug: kth-largest-element-in-an-array
type: leetcode
title: "Kth Largest Element in an Array"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-215", "堆", "数组中的第K个最大元素", "kth-largest-element-in-an-array", "array", "divide-and-conquer", "quickselect", "sorting", "heap-priority-queue"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.heap]
task_key: algo.kth_largest
entrypoint: kth_largest
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def kth_largest(nums, k):
      raise NotImplementedError
solution_code: |
  def kth_largest(nums, k):
      import heapq
      heap = []
      for x in nums:
          heapq.heappush(heap, x)
          if len(heap) > k:
              heapq.heappop(heap)
      return heap[0]
fixtures:
  - id: lc_215_0
    name: "Input [4, 2, 8, 8], 2"
    args: [[4, 2, 8, 8], 2]
    expected: 8
    comparator_id: exact_equal
  - id: lc_215_1
    name: "Input [-3, -1], 2"
    args: [[-3, -1], 2]
    expected: -3
    comparator_id: exact_equal
  - id: lc_215_2
    name: "Input [7], 1"
    args: [[7], 1]
    expected: 7
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.heap
    title: "Kth Largest Element in an Array · correctness"
    criteria:
      - "Find the kth largest element counting duplicates separately. k is valid and starts at 1. Avoid a full sort."
  - id: reasoning
    skill_id: algo.heap
    title: Explain the invariant and cost
    criteria:
      - "Keep just k largest elements with their smallest at the root. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Kth Largest Element in an Array on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Keep just k largest elements with their smallest at the root."
---

# 215. Kth Largest Element in an Array

Find the kth largest element counting duplicates separately. k is valid and starts at 1. Avoid a full sort.

Implement `kth_largest(nums, k)`.

## Examples

- `[4, 2, 8, 8], 2` → `8`
- `[-3, -1], 2` → `-3`
