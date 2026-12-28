---
card_id: algo.rotate
slug: rotate-array
type: leetcode
title: "Rotate Array"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-189", "普通数组", "轮转数组", "rotate-array", "array", "math", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.array]
task_key: algo.rotate
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def rotate(nums, k):
      raise NotImplementedError

  def run_case(nums, k):
      rotate(nums, k)
      return nums
solution_code: |
  def rotate(nums, k):

      def flip(i, j):
          while i < j:
              nums[i], nums[j] = (nums[j], nums[i])
              i += 1
              j -= 1
      k %= len(nums)
      flip(0, len(nums) - 1)
      flip(0, k - 1)
      flip(k, len(nums) - 1)

  def run_case(nums, k):
      rotate(nums, k)
      return nums
fixtures:
  - id: lc_189_0
    name: "Input [1, 2, 3, 4], 1"
    args: [[1, 2, 3, 4], 1]
    expected: [4, 1, 2, 3]
    comparator_id: exact_equal
  - id: lc_189_1
    name: "Input [1, 2, 3], 5"
    args: [[1, 2, 3], 5]
    expected: [2, 3, 1]
    comparator_id: exact_equal
  - id: lc_189_2
    name: "Input [4], 0"
    args: [[4], 0]
    expected: [4]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.array
    title: "Rotate Array · correctness"
    criteria:
      - "Shift a nonempty array right by k ≥ 0 positions with wraparound. Modify the input in place. Tests inspect the result."
  - id: reasoning
    skill_id: algo.array
    title: Explain the invariant and cost
    criteria:
      - "Reduce k modulo the length. Reverse the whole array, then reverse each part. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Rotate Array on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Reduce k modulo the length. Reverse the whole array, then reverse each part."
---

# 189. Rotate Array

Shift a nonempty array right by k ≥ 0 positions with wraparound. Modify the input in place. Tests inspect the result.

Implement `rotate(nums, k)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 2, 3, 4], 1` → `[4, 1, 2, 3]`
- `[1, 2, 3], 5` → `[2, 3, 1]`
