---
card_id: pycourse.11_heapq_bisect
slug: pycourse-11-heapq-bisect
type: syntax_drill
title: "11 · Heaps (heapq) & Binary Search (bisect)"
domain: python_basics
difficulty: medium
tags: [python-course, python-syntax, lesson-11]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.heapq_bisect
task_key: pycourse.11_heapq_bisect
entrypoint: kth_smallest_and_insert_pos
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  import bisect
  import heapq

  def kth_smallest_and_insert_pos(nums, k, target):
      """Return [kth_smallest, insert_pos] using heapq and bisect.

      - kth_smallest: 1-indexed k-th smallest value in nums (use heapq).
      - insert_pos: leftmost index where target fits in sorted(nums) (use bisect_left).
      """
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
    title: Min-heap via heapq and binary search via bisect_left
    criteria:
      - Copy list before `heapq.heapify` and pop `k` times for k-th smallest; use `bisect.bisect_left` on the sorted list for insertion index.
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

Implement `kth_smallest_and_insert_pos(nums, k, target)` returning `[kth_smallest, insert_pos]` where `k` is 1-indexed.
