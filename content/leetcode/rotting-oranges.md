---
card_id: algo.oranges_rotting
slug: rotting-oranges
type: leetcode
title: "Rotting Oranges"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-994", "图论", "腐烂的橘子", "rotting-oranges", "breadth-first-search", "array", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.graph]
task_key: algo.oranges_rotting
entrypoint: oranges_rotting
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def oranges_rotting(grid):
      raise NotImplementedError
solution_code: |
  def oranges_rotting(grid):
      from collections import deque
      q = deque()
      fresh = t = 0
      for i, row in enumerate(grid):
          for j, x in enumerate(row):
              if x == 2:
                  q.append((i, j, 0))
              if x == 1:
                  fresh += 1
      while q:
          i, j, t = q.popleft()
          for r, c in [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]:
              if 0 <= r < len(grid) and 0 <= c < len(grid[0]) and (grid[r][c] == 1):
                  grid[r][c] = 2
                  fresh -= 1
                  q.append((r, c, t + 1))
      return -1 if fresh else t
fixtures:
  - id: lc_994_0
    name: "Input [[2, 1, 1], [0, 1, 1]]"
    args: [[[2, 1, 1], [0, 1, 1]]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_994_1
    name: "Input [[2, 0, 1]]"
    args: [[[2, 0, 1]]]
    expected: -1
    comparator_id: exact_equal
  - id: lc_994_2
    name: "Input [[0, 2]]"
    args: [[[0, 2]]]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.graph
    title: "Rotting Oranges · correctness"
    criteria:
      - "Each minute, every rotten orange (2) spoils adjacent fresh ones (1) in four directions. Empty cells (0) block spread. Return minutes until all rot or −1 if impossible."
  - id: reasoning
    skill_id: algo.graph
    title: Explain the invariant and cost
    criteria:
      - "Start a breadth-first search from all rotten cells at once. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Rotting Oranges on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Start a breadth-first search from all rotten cells at once."
---

# 994. Rotting Oranges

Each minute, every rotten orange (2) spoils adjacent fresh ones (1) in four directions. Empty cells (0) block spread. Return minutes until all rot or −1 if impossible.

Implement `oranges_rotting(grid)`.

## Examples

- `[[2, 1, 1], [0, 1, 1]]` → `3`
- `[[2, 0, 1]]` → `-1`
