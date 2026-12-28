---
card_id: algo.word_exists
slug: word-search
type: leetcode
title: "Word Search"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-79", "回溯", "单词搜索", "word-search", "depth-first-search", "array", "string", "backtracking", "matrix"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.word_exists
entrypoint: word_exists
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def word_exists(board, word):
      raise NotImplementedError
solution_code: |
  def word_exists(board, word):
      m, n = (len(board), len(board[0]))

      def match(i, j, k):
          if not (0 <= i < m and 0 <= j < n) or board[i][j] != word[k]:
              return False
          if k + 1 == len(word):
              return True
          board[i][j] = None
          ok = any((match(r, c, k + 1) for r, c in [(i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)]))
          board[i][j] = word[k]
          return ok
      return any((match(i, j, 0) for i in range(m) for j in range(n)))
fixtures:
  - id: lc_79_0
    name: "Input [[\"a\", \"b\"], [\"d\", \"c\"]], \"abc\""
    args: [[["a", "b"], ["d", "c"]], "abc"]
    expected: true
    comparator_id: exact_equal
  - id: lc_79_1
    name: "Input [[\"a\", \"b\"]], \"aba\""
    args: [[["a", "b"]], "aba"]
    expected: false
    comparator_id: exact_equal
  - id: lc_79_2
    name: "Input [[\"a\"]], \"a\""
    args: [[["a"]], "a"]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Word Search · correctness"
    criteria:
      - "Can you spell a nonempty word by moving horizontally or vertically through a grid of letters without repeating cells?"
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Mark a visited cell only for the duration of the current path. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Word Search on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Mark a visited cell only for the duration of the current path."
---

# 79. Word Search

Can you spell a nonempty word by moving horizontally or vertically through a grid of letters without repeating cells?

Implement `word_exists(board, word)`.

## Examples

- `[["a", "b"], ["d", "c"]], "abc"` → `true`
- `[["a", "b"]], "aba"` → `false`
