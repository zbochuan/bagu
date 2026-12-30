---
card_id: pycourse.10_deque_stack_queue
slug: pycourse-10-deque-stack-queue
type: syntax_drill
title: "10 · Stacks (list) & Queues (deque)"
domain: python_basics
difficulty: medium
tags: [python-course, python-syntax, lesson-10]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.stack_deque
task_key: pycourse.10_deque_stack_queue
entrypoint: bfs_shortest_steps
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  from collections import defaultdict, deque

  def bfs_shortest_steps(n, edges, start, target):
      """Return the shortest unweighted distance from start to target, or -1.

      Graph has nodes 0..n-1 and undirected edges [u, v].
      Use collections.deque for O(1) popleft().
      """
      raise NotImplementedError
solution_code: |
  from collections import defaultdict, deque

  def bfs_shortest_steps(n, edges, start, target):
      if start == target:
          return 0
      adj = defaultdict(list)
      for u, v in edges:
          adj[u].append(v)
          adj[v].append(u)
      q = deque([(start, 0)])
      visited = {start}
      while q:
          node, dist = q.popleft()
          for nxt in adj[node]:
              if nxt == target:
                  return dist + 1
              if nxt not in visited:
                  visited.add(nxt)
                  q.append((nxt, dist + 1))
      return -1
fixtures:
  - id: bfs_connected
    name: Shortest path across multiple routes
    kwargs:
      n: 5
      edges: [[0, 1], [1, 2], [2, 4], [0, 3], [3, 4]]
      start: 0
      target: 4
    expected: 2
    comparator_id: exact_equal
  - id: bfs_unreachable
    name: Disconnected target
    kwargs:
      n: 4
      edges: [[0, 1], [2, 3]]
      start: 0
      target: 3
    expected: -1
    comparator_id: exact_equal
  - id: bfs_same_node
    name: Start equals target
    kwargs:
      n: 3
      edges: [[0, 1]]
      start: 2
      target: 2
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: deque_bfs_core
    skill_id: python.stack_deque
    required: true
    title: O(1) deque BFS with visited-on-enqueue
    criteria:
      - Use `deque.popleft()` (not `list.pop(0)`), mark nodes visited when enqueuing, and return `-1` if unreachable.
hints:
  - tier: intuition
    content: Standard BFS finds the shortest unweighted path. Mark nodes as visited when pushing them into the queue so they aren't enqueued twice.
  - tier: key_api
    content: "Use `adj = defaultdict(list)`, `q = deque([(start, 0)])`, `visited = {start}`, and `node, dist = q.popleft()`."
  - tier: pseudocode
    content: |
      1. If `start == target`: return `0`.
      2. Build undirected adjacency list `adj`.
      3. Initialize `q = deque([(start, 0)])` and `visited = {start}`.
      4. While `q`: pop left `(node, dist)`; for each neighbor `nxt`, return `dist + 1` if target, else mark visited and append `(nxt, dist + 1)`.
      5. Return `-1`.
---

# Lesson 10 · Stacks (`list`) & Queues (`deque`) (10m)

## Syntax Quick Reference

```python
from collections import deque

# Stack (LIFO) with plain list
stack = []
stack.append(x)      # O(1)
top = stack.pop()    # O(1)

# Queue (FIFO) with deque — NEVER use list.pop(0) (that is O(n)!)
q = deque([(start, 0)])
node, dist = q.popleft()   # O(1)
q.append((nxt, dist + 1))  # O(1)
visited = {start}          # set literal with initial item
```

## Task

Implement `bfs_shortest_steps(n, edges, start, target)` returning the minimum number of undirected edges from `start` to `target`, or `-1` if unreachable.
