---
card_id: pycourse.11_heapq_bisect
slug: pycourse-11-heapq-bisect
type: syntax_drill
title: "11 · Heaps (heapq) & Binary Search (bisect)"
domain: python_basics
difficulty: medium
tags: [python-course, python-syntax, lesson-11]
content_revision: 2
rubric_revision: 2
source: seed
skill_ids:
  - python.heapq_bisect
  - algo.heap_topk
task_key: pycourse.11_heapq_bisect
entrypoint: kth_smallest_and_insert_pos
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def kth_smallest_and_insert_pos(nums, k, target):
      raise NotImplementedError
solution_code: |
  import bisect
  import heapq

  def kth_smallest_and_insert_pos(nums, k, target):
      heap = nums[:]
      heapq.heapify(heap)
      kth = None
      for _ in range(k):
          kth = heapq.heappop(heap)
      insert_pos = bisect.bisect_left(sorted(nums), target)
      return [kth, insert_pos]
fixtures:
  - id: heap_bisect_basic
    name: Basic heap pop and leftmost insert index
    kwargs:
      nums: [7, 2, 5, 2, 9]
      k: 3
      target: 2
    expected: [5, 0]
    comparator_id: exact_equal
  - id: heap_bisect_end
    name: Target larger than all elements
    kwargs:
      nums: [10, 4, 6]
      k: 1
      target: 20
    expected: [4, 3]
    comparator_id: exact_equal
  - id: heap_bisect_mid
    name: Target falls between values
    kwargs:
      nums: [10, 1, 5, 8]
      k: 4
      target: 6
    expected: [10, 2]
    comparator_id: exact_equal
rubric:
  - id: heapq_bisect_core
    skill_id: python.heapq_bisect
    required: true
    title: Find the first valid insertion point
    criteria:
      - Use binary search on an ordered sequence. Explain why the left boundary includes every copy of the target.
  - id: heap_selection
    skill_id: algo.heap_topk
    title: Select the k-th smallest value
    criteria:
      - Use a heap to select the k-th value, counting repeats without mutating the original list. Explain when selection alone saves work over sorting.
hints:
  - tier: intuition
    content: Python's `heapq` is a min-heap, so popping `k` times yields the k-th smallest. `bisect_left` finds the first index `>= target` in O(log n).
  - tier: key_api
    content: "Use `heap = nums[:]`, `heapq.heapify(heap)`, `heapq.heappop(heap)`, and `bisect.bisect_left(sorted(nums), target)`."
  - tier: pseudocode
    content: |
      1. Copy `heap = nums[:]` and call `heapq.heapify(heap)`.
      2. Pop `k` times to get `kth`.
      3. Compute `insert_pos = bisect.bisect_left(sorted(nums), target)`.
      4. Return `[kth, insert_pos]`.
---

# Lesson 11 · Heaps (`heapq`) & Binary Search (`bisect`) (10m)

## Syntax Quick Reference

```python
import bisect, heapq

# heapq is a MIN-heap (negate values for max-heap)
heap = nums[:]
heapq.heapify(heap)              # O(n) in-place
val = heapq.heappop(heap)        # O(log n)
heapq.heappush(heap, new_val)    # O(log n)

# Binary search on a sorted list
arr = [1, 2, 2, 5]
bisect.bisect_left(arr, 2)       # 1 (first index >= 2)
bisect.bisect_right(arr, 2)      # 3 (first index > 2)
```

## Task

Implement `kth_smallest_and_insert_pos(nums, k, target)`. Return `[kth_smallest, insert_pos]`. Count repeated values separately and take `k` from 1 to the list length. Give the zero-based position where `target` would go **before** all equal values in ascending order. Keep `nums` unchanged. Practice both heap selection and binary search.

**Example** `([7, 2, 5, 2, 9], 3, 2)` → `[5, 0]`.
