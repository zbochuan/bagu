---
card_id: algo.pascal
slug: pascals-triangle
type: leetcode
title: "Pascal's Triangle"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-118", "动态规划", "杨辉三角", "pascals-triangle", "array", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.pascal
entrypoint: pascal
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def pascal(n):
      raise NotImplementedError
solution_code: |
  def pascal(n):
      out = []
      row = [1]
      for _ in range(n):
          out.append(row)
          row = [x + y for x, y in zip([0] + row, row + [0])]
      return out
fixtures:
  - id: lc_118_0
    name: "Input 4"
    args: [4]
    expected: [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]]
    comparator_id: exact_equal
  - id: lc_118_1
    name: "Input 1"
    args: [1]
    expected: [[1]]
    comparator_id: exact_equal
  - id: lc_118_2
    name: "Input 2"
    args: [2]
    expected: [[1], [1, 1]]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Pascal's Triangle · correctness"
    criteria:
      - "Return the first n rows of Pascal’s triangle. Begin with [1]. Each interior value sums its two parents."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Pad each previous row with one zero on opposite ends before addition. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Pascal's Triangle on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Pad each previous row with one zero on opposite ends before addition."
---

# 118. Pascal's Triangle

Return the first n rows of Pascal’s triangle. Begin with [1]. Each interior value sums its two parents.

Implement `pascal(n)`.

## Examples

- `4` → `[[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]]`
- `1` → `[[1]]`
