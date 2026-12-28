---
card_id: algo.num_islands
slug: number-of-islands
type: leetcode
title: "Number of Islands"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-200", "图论", "岛屿数量", "number-of-islands", "depth-first-search", "breadth-first-search", "union-find", "array", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.graph]
task_key: algo.num_islands
entrypoint: num_islands
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def num_islands(grid):
      raise NotImplementedError
solution_code: |
  def num_islands(grid):
      land = {(i, j) for i, row in enumerate(grid) for j, x in enumerate(row) if x == '1'}
      count = 0
      while land:
          count += 1
          stack = [land.pop()]
          while stack:
              i, j = stack.pop()
              for p in [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]:
                  if p in land:
                      land.remove(p)
                      stack.append(p)
      return count
fixtures:
  - id: lc_200_0
    name: "Input [[\"1\", \"1\", \"0\"], [\"0\", \"0\", \"1\"]]"
    args: [[["1", "1", "0"], ["0", "0", "1"]]]
    expected: 2
    comparator_id: exact_equal
  - id: lc_200_1
    name: "Input [[\"0\"]]"
    args: [[["0"]]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_200_2
    name: "Input [[\"1\", \"1\"]]"
    args: [[["1", "1"]]]
    expected: 1
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.graph
    title: "Number of Islands · correctness"
    criteria:
      - "Count groups of land connected horizontally or vertically. Rows contain the characters 1 for land and 0 for water."
  - id: reasoning
    skill_id: algo.graph
    title: Explain the invariant and cost
    criteria:
      - "Flood each newly discovered island before resuming the scan. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Number of Islands on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Flood each newly discovered island before resuming the scan."
---

# 200. Number of Islands

Count groups of land connected horizontally or vertically. Rows contain the characters 1 for land and 0 for water.

Implement `num_islands(grid)`.

## Examples

- `[["1", "1", "0"], ["0", "0", "1"]]` → `2`
- `[["0"]]` → `0`
