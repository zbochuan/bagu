---
card_id: algo.combination_sum
slug: combination-sum
type: leetcode
title: "Combination Sum"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-39", "回溯", "组合总和", "combination-sum", "array", "backtracking"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.combination_sum
entrypoint: combination_sum
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def combination_sum(candidates, target):
      raise NotImplementedError
solution_code: |
  def combination_sum(candidates, target):
      out = []

      def visit(start, left, path):
          if not left:
              out.append(path)
          for i in range(start, len(candidates)):
              x = candidates[i]
              if x <= left:
                  visit(i, left - x, path + [x])
      visit(0, target, [])
      return out
fixtures:
  - id: lc_39_0
    name: "Input [2, 3, 7], 7"
    args: [[2, 3, 7], 7]
    expected: [[2, 2, 3], [7]]
    comparator_id: unordered_equal
  - id: lc_39_1
    name: "Input [4], 3"
    args: [[4], 3]
    expected: []
    comparator_id: unordered_equal
  - id: lc_39_2
    name: "Input [3], 6"
    args: [[3], 6]
    expected: [[3, 3]]
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Combination Sum · correctness"
    criteria:
      - "Return unique combinations adding to target. Distinct positive candidates may be reused without limit. Order is free."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Restrict recursion to the current index or later so that permutations never repeat. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Combination Sum on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Restrict recursion to the current index or later so that permutations never repeat."
---

# 39. Combination Sum

Return unique combinations adding to target. Distinct positive candidates may be reused without limit. Order is free.

Implement `combination_sum(candidates, target)`.

## Examples

- `[2, 3, 7], 7` → `[[2, 2, 3], [7]]`
- `[4], 3` → `[]`
