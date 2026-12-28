---
card_id: algo.lru_cache
slug: lru-cache
type: leetcode
title: LRU Cache (O(1) Operations)
domain: algorithms
difficulty: medium
tags: [lru-cache, hash-map, doubly-linked-list, design, "hot-100", "lc-146", "链表", "LRU 缓存", "lru-cache", "design", "hash-table", "linked-list", "doubly-linked-list"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - algo.hash_linked_list
  - python.collections
task_key: algo.lru_cache
entrypoint: run_lru_ops
time_budget_min: 20
cheatsheet_refs:
  - cheatsheets/python-collections-algo.md
starter_code: |
  from collections import OrderedDict

  class LRUCache:
      def __init__(self, capacity: int):
          # TODO: Initialize O(1) LRU cache storage
          raise NotImplementedError

      def get(self, key: int) -> int:
          raise NotImplementedError

      def put(self, key: int, value: int) -> None:
          raise NotImplementedError

  def run_lru_ops(capacity: int, ops: list):
      """Execute a sequence of ['get', key] / ['put', key, value] ops."""
      cache = LRUCache(capacity)
      out = []
      for op in ops:
          if op[0] == "get":
              out.append(cache.get(op[1]))
          else:
              cache.put(op[1], op[2])
              out.append(None)
      return out
solution_code: |
  from collections import OrderedDict

  class LRUCache:
      def __init__(self, capacity: int):
          self.capacity = capacity
          self.cache = OrderedDict()

      def get(self, key: int) -> int:
          if key not in self.cache:
              return -1
          self.cache.move_to_end(key)
          return self.cache[key]

      def put(self, key: int, value: int) -> None:
          if key in self.cache:
              self.cache.move_to_end(key)
              self.cache[key] = value
              return
          if len(self.cache) >= self.capacity:
              self.cache.popitem(last=False)
          self.cache[key] = value

  def run_lru_ops(capacity: int, ops: list):
      cache = LRUCache(capacity)
      out = []
      for op in ops:
          if op[0] == "get":
              out.append(cache.get(op[1]))
          else:
              cache.put(op[1], op[2])
              out.append(None)
      return out
fixtures:
  - id: lru_standard
    name: Classic eviction sequence
    kwargs:
      capacity: 2
      ops:
        - ["put", 1, 1]
        - ["put", 2, 2]
        - ["get", 1]
        - ["put", 3, 3]
        - ["get", 2]
        - ["put", 4, 4]
        - ["get", 1]
        - ["get", 3]
        - ["get", 4]
    expected: [null, null, 1, null, -1, null, -1, 3, 4]
    comparator_id: exact_equal
  - id: lru_update_existing
    name: Updating existing key refreshes recency without evicting
    kwargs:
      capacity: 2
      ops:
        - ["put", 1, 10]
        - ["put", 2, 20]
        - ["put", 1, 100]
        - ["put", 3, 30]
        - ["get", 1]
        - ["get", 2]
        - ["get", 3]
    expected: [null, null, null, null, 100, -1, 30]
    comparator_id: exact_equal
  - id: lru_cap_one
    name: Capacity 1 edge case
    kwargs:
      capacity: 1
      ops:
        - ["put", 5, 50]
        - ["get", 5]
        - ["put", 6, 60]
        - ["get", 5]
        - ["get", 6]
    expected: [null, 50, null, -1, 60]
    comparator_id: exact_equal
rubric:
  - id: o1_ops
    skill_id: algo.hash_linked_list
    required: true
    title: O(1) get and put complexity
    criteria:
      - Support both get and put in O(1) average time using a hash map plus doubly linked list or OrderedDict.
  - id: recency_update
    skill_id: python.collections
    required: true
    title: Correct recency refresh on hit and update
    criteria:
      - Refresh recency on both get hit and put of an existing key without triggering eviction.
follow_up_prompts:
  - How would you implement LRUCache without OrderedDict using a custom doubly linked list?
  - How does LRU compare to LFU and KV-cache eviction policies in LLM serving?
hints:
  - tier: intuition
    content: Combine a hash map for O(1) lookup with an ordered doubly linked list for O(1) move-to-tail and head eviction.
  - tier: key_api
    content: OrderedDict.move_to_end(key) and OrderedDict.popitem(last=False).
  - tier: pseudocode
    content: |
      get(k): if missing return -1; move_to_end(k); return val
      put(k, v): if exists update & move_to_end; else if full popitem(last=False); insert
---

# LRU Cache (O(1) Operations)

Implement an **LRU (Least Recently Used) Cache** supporting `get(key)` and `put(key, value)` in $O(1)$ time.

- `get(key)` returns the value if present (and marks the key as most recently used), otherwise `-1`.
- `put(key, value)` inserts or updates the key (marking it most recently used). If capacity is exceeded on a new key, evict the least recently used key.
- Leave `run_lru_ops(capacity, ops)` intact — it executes declarative operation sequences against your class.
