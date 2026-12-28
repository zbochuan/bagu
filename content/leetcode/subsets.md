---
card_id: algo.subsets
slug: subsets
type: leetcode
title: "Subsets"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-78", "回溯", "子集", "subsets", "bit-manipulation", "array", "backtracking"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.subsets
entrypoint: subsets
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def subsets(nums):
      raise NotImplementedError
solution_code: |
  def subsets(nums):
      out = [[]]
      for x in nums:
          out += [s + [x] for s in out]
      return out
fixtures:
  - id: lc_78_0
    name: "Input [1, 2]"
    args: [[1, 2]]
    expected: [[], [1], [2], [1, 2]]
    comparator_id: unordered_equal
  - id: lc_78_1
    name: "Input [0]"
    args: [[0]]
    expected: [[], [0]]
    comparator_id: unordered_equal
  - id: lc_78_2
    name: "Input []"
    args: [[]]
    expected: [[]]
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Subsets · correctness"
    criteria:
      - "Return every subset of a list of distinct integers, including the empty set. Order is free."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Each new value doubles the collection of subsets. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Subsets on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Each new value doubles the collection of subsets."
---

# 78. Subsets

Return every subset of a list of distinct integers, including the empty set. Order is free.

Implement `subsets(nums)`.

## Examples

- `[1, 2]` → `[[], [1], [2], [1, 2]]`
- `[0]` → `[[], [0]]`
