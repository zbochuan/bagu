---
card_id: algo.top_k_frequent
slug: top-k-frequent
type: leetcode
title: Top K Frequent Elements
domain: algorithms
difficulty: medium
tags: [heap, hash-map, bucket-sort, frequency, "hot-100", "lc-347", "堆", "前 K 个高频元素", "top-k-frequent-elements", "array", "hash-table", "divide-and-conquer", "bucket-sort", "counting", "quickselect", "sorting", "heap-priority-queue"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - algo.heap_topk
  - python.collections
task_key: algo.top_k_frequent
entrypoint: top_k_frequent
time_budget_min: 15
cheatsheet_refs:
  - cheatsheets/python-collections-algo.md
starter_code: |
  from collections import Counter
  import heapq

  def top_k_frequent(nums, k):
      """Return the k most frequent elements in any order."""
      # TODO: Aim for O(n log k) with a min-heap or O(n) with bucket sort
      raise NotImplementedError
solution_code: |
  from collections import Counter
  import heapq

  def top_k_frequent(nums, k):
      counts = Counter(nums)
      heap = []
      for num, freq in counts.items():
          heapq.heappush(heap, (freq, num))
          if len(heap) > k:
              heapq.heappop(heap)
      return [num for _, num in heap]
fixtures:
  - id: topk_basic
    name: Basic frequency ranking
    kwargs:
      nums: [1, 1, 1, 2, 2, 3]
      k: 2
    expected: [1, 2]
    comparator_id: unordered_equal
  - id: topk_negatives
    name: Negative integers and unordered result
    kwargs:
      nums: [4, -1, -1, 2, -1, 2, 3, 4, 4, 4]
      k: 2
    expected: [4, -1]
    comparator_id: unordered_equal
  - id: topk_single
    name: Single element array
    kwargs:
      nums: [7]
      k: 1
    expected: [7]
    comparator_id: unordered_equal
rubric:
  - id: frequency_counting
    skill_id: python.collections
    required: true
    title: Frequency counting
    criteria:
      - Count element frequencies in O(n) time using Counter or a dict.
  - id: bounded_topk
    skill_id: algo.heap_topk
    required: true
    title: Sub-n-log-n selection
    criteria:
      - Select top k elements using a size-k min-heap (O(n log k)) or bucket sort (O(n)) instead of full sorting.
follow_up_prompts:
  - Compare the time/space trade-offs of a size-k min-heap, bucket sort, and quickselect.
hints:
  - tier: intuition
    content: Maintain a min-heap of size k keyed by frequency so the lowest-frequency candidate is evicted first.
  - tier: key_api
    content: Counter(nums), heapq.heappush(heap, (freq, num)), heapq.heappop(heap).
  - tier: pseudocode
    content: |
      counts = Counter(nums)
      for num, freq in counts.items():
          heappush(heap, (freq, num))
          if len(heap) > k: heappop(heap)
      return [num for _, num in heap]
---

# Top K Frequent Elements

Given an integer array `nums` and an integer `k`, return the `k` most frequent elements. You may return the answer in any order.
