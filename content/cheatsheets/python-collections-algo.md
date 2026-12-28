---
id: python-collections-algo
title: Python Collections, Heaps & Graph Patterns
domain: algorithms
tags: [python, collections, heapq, deque,lru-cache, topological-sort]
---

# Python Collections, Heaps & Graph Patterns

Essential standard-library idioms for algorithmic interviews in Python 3.12.

## 1. OrderedDict for O(1) LRU Cache

```python
from collections import OrderedDict

cache = OrderedDict()
cache[key] = val
cache.move_to_end(key)        # mark most recently used
old_key, old_val = cache.popitem(last=False)  # evict least recently used
```

Alternative: custom doubly linked list with sentinel `head` / `tail` nodes + dict `key -> Node`.

## 2. Sorting & Interval Merging

```python
intervals.sort(key=lambda iv: (iv[0], iv[1]))
merged = []
for start, end in intervals:
    if not merged or start > merged[-1][1]:
        merged.append([start, end])
    else:
        merged[-1][1] = max(merged[-1][1], end)
```

Time: $O(n \log n)$ sort + $O(n)$ sweep. Check whether touching endpoints `[1,4]` and `[4,5]` merge (`>=` vs `>`).

## 3. Heapq (Min-Heap) Top-K Pattern

Python's `heapq` is a **min-heap** only.

```python
import heapq
from collections import Counter

# Top-K largest using bounded min-heap of size k: O(n log k)
heap = []
for item, count in Counter(nums).items():
    heapq.heappush(heap, (count, item))
    if len(heap) > k:
        heapq.heappop(heap)
result = [item for _, item in sorted(heap, reverse=True)]

# Max-heap trick: negate numeric priority
heapq.heappush(heap, (-priority, tiebreaker, item))
```

Note: always include a unique `tiebreaker` if `item` is not comparable (e.g., dicts or custom objects).

## 4. Kahn's Algorithm (BFS Topological Sort)

```python
from collections import deque

indegree = [0] * n
adj = [[] for _ in range(n)]
for u, v in edges:  # u -> v (u must come before v)
    adj[u].append(v)
    indegree[v] += 1

q = deque(i for i in range(n) if indegree[i] == 0)
order = []
while q:
    node = q.popleft()
    order.append(node)
    for nxt in adj[node]:
        indegree[nxt] -= 1
        if indegree[nxt] == 0:
            q.append(nxt)

has_cycle = len(order) != n
```

Complexity: $O(V + E)$ time and space.
