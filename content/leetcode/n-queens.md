---
card_id: algo.solve_queens
slug: n-queens
type: leetcode
title: "N-Queens"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-51", "回溯", "N 皇后", "n-queens", "array", "backtracking", "algorithm-x"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.solve_queens
entrypoint: solve_queens
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def solve_queens(n):
      raise NotImplementedError
solution_code: |
  def solve_queens(n):
      out = []

      def place(board, cols, up, down):
          r = len(board)
          if r == n:
              out.append(board)
          for c in range(n):
              if c in cols or r + c in up or r - c in down:
                  continue
              row = '.' * c + 'Q' + '.' * (n - c - 1)
              place(board + [row], cols | {c}, up | {r + c}, down | {r - c})
      place([], set(), set(), set())
      return out
fixtures:
  - id: lc_51_0
    name: "Input 4"
    args: [4]
    expected: [[".Q..", "...Q", "Q...", "..Q."], ["..Q.", "Q...", "...Q", ".Q.."]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
  - id: lc_51_1
    name: "Input 1"
    args: [1]
    expected: [["Q"]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
  - id: lc_51_2
    name: "Input 3"
    args: [3]
    expected: []
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "N-Queens · correctness"
    criteria:
      - "List all arrangements of n queens on an n by n board with no shared row, column or diagonal. Use Q for queens and dots for free cells. Board order is free."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Place one per row. The sum and difference of row and column identify the two diagonals. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace N-Queens on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Place one per row. The sum and difference of row and column identify the two diagonals."
---

# 51. N-Queens

List all arrangements of n queens on an n by n board with no shared row, column or diagonal. Use Q for queens and dots for free cells. Board order is free.

Implement `solve_queens(n)`.

## Examples

- `4` → `[[".Q..", "...Q", "Q...", "..Q."], ["..Q.", "Q...", "...Q", ".Q.."]]`
- `1` → `[["Q"]]`
