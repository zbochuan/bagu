---
card_id: algo.move_zeroes
slug: move-zeroes
type: leetcode
title: "Move Zeroes"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-283", "双指针", "移动零", "move-zeroes", "array", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.two_pointers]
task_key: algo.move_zeroes
entrypoint: run_case
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def move_zeroes(nums):
      raise NotImplementedError

  def run_case(nums):
      move_zeroes(nums)
      return nums
solution_code: |
  def move_zeroes(nums):
      write = 0
      for i, x in enumerate(nums):
          if x:
              nums[write], nums[i] = (x, nums[write])
              write += 1

  def run_case(nums):
      move_zeroes(nums)
      return nums
fixtures:
  - id: lc_283_0
    name: "Input [0, 5, 0, -1]"
    args: [[0, 5, 0, -1]]
    expected: [5, -1, 0, 0]
    comparator_id: exact_equal
  - id: lc_283_1
    name: "Input [0]"
    args: [[0]]
    expected: [0]
    comparator_id: exact_equal
  - id: lc_283_2
    name: "Input [1, 2]"
    args: [[1, 2]]
    expected: [1, 2]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.two_pointers
    title: "Move Zeroes · correctness"
    criteria:
      - "Move zeros to the end in place, retaining the relative order of all other values. The adapter checks the mutated list."
  - id: reasoning
    skill_id: algo.two_pointers
    title: Explain the invariant and cost
    criteria:
      - "Track the next slot for a nonzero value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Move Zeroes on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Track the next slot for a nonzero value."
---

# 283. Move Zeroes

Move zeros to the end in place, retaining the relative order of all other values. The adapter checks the mutated list.

Implement `move_zeroes(nums)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[0, 5, 0, -1]` → `[5, -1, 0, 0]`
- `[0]` → `[0]`
