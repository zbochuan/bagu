---
card_id: algo.permute
slug: permutations
type: leetcode
title: "Permutations"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-46", "回溯", "全排列", "permutations", "array", "backtracking"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.permute
entrypoint: permute
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def permute(nums):
      raise NotImplementedError
solution_code: |
  def permute(nums):
      if not nums:
          return [[]]
      return [[x] + tail for i, x in enumerate(nums) for tail in permute(nums[:i] + nums[i + 1:])]
fixtures:
  - id: lc_46_0
    name: "Input [1, 2]"
    args: [[1, 2]]
    expected: [[1, 2], [2, 1]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
  - id: lc_46_1
    name: "Input [0]"
    args: [[0]]
    expected: [[0]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
  - id: lc_46_2
    name: "Input [1, 2, 3]"
    args: [[1, 2, 3]]
    expected: [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Permutations · correctness"
    criteria:
      - "Return all orderings of distinct integers. The outer list can be in any order."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Choose the first value and permute the rest. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Permutations on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Choose the first value and permute the rest."
---

# 46. Permutations

Return all orderings of distinct integers. The outer list can be in any order.

Implement `permute(nums)`.

## Examples

- `[1, 2]` → `[[1, 2], [2, 1]]`
- `[0]` → `[[0]]`
