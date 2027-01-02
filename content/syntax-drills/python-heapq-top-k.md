---
card_id: drill.python_heapq_top_k
slug: drill-python-heapq-top-k
type: syntax_drill
title: Top-K Largest with Python heapq
domain: algorithms
difficulty: easy
tags: [syntax-drill, python, heapq]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - algo.heap_topk
task_key: drill.python_heapq_top_k
entrypoint: top_k_largest
time_budget_min: 3
cheatsheet_refs:
  - cheatsheets/python-collections-algo.md
starter_code: |
  import heapq

  def top_k_largest(nums, k):
      """Return the k largest numbers in descending order using heapq."""
      # TODO: Use heapq.nlargest or a bounded min-heap
      raise NotImplementedError
solution_code: |
  import heapq

  def top_k_largest(nums, k):
      if k <= 0:
          return []
      heap = []
      for x in nums:
          if len(heap) < k:
              heapq.heappush(heap, x)
          elif x > heap[0]:
              heapq.heapreplace(heap, x)
      return sorted(heap, reverse=True)
fixtures:
  - id: heapq_basic
    name: Mixed positive/negative integers
    kwargs:
      nums: [3, 1, 9, -2, 5, 9, 4]
      k: 3
    expected: [9, 9, 5]
    comparator_id: exact_equal
  - id: heapq_k_zero
    name: k = 0 returns empty list
    kwargs:
      nums: [1, 2, 3]
      k: 0
    expected: []
    comparator_id: exact_equal
rubric:
  - id: heap_api
    skill_id: algo.heap_topk
    required: true
    title: Correct heapq usage and descending order
    criteria:
      - Use heapq with O(n log k) selection and return k largest elements sorted descending.
hints:
  - tier: key_api
    content: heapq.heappush, heapq.heapreplace, or heapq.nlargest(k, nums).
  - tier: pseudocode
    content: |
      1. If `k <= 0`, return an empty list.
      2. Keep up to `k` values in a min-heap. Count duplicates separately.
      3. Once the heap is full, replace the minimum only when a larger value arrives.
      4. Return the retained values in descending order.
---

# Top-K Largest with Python `heapq`

3-minute drill: return the `k` largest elements from `nums` in descending order using `heapq`. Return `[]` when `k <= 0`.
