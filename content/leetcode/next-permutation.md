---
card_id: algo.next_permutation
slug: next-permutation
type: leetcode
title: "Next Permutation"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-31", "技巧", "下一个排列", "next-permutation", "array", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.techniques]
task_key: algo.next_permutation
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def next_permutation(nums):
      raise NotImplementedError

  def run_case(nums):
      next_permutation(nums)
      return nums
solution_code: |
  def next_permutation(nums):
      i = len(nums) - 2
      while i >= 0 and nums[i] >= nums[i + 1]:
          i -= 1
      if i >= 0:
          j = len(nums) - 1
          while nums[j] <= nums[i]:
              j -= 1
          nums[i], nums[j] = (nums[j], nums[i])
      l, r = (i + 1, len(nums) - 1)
      while l < r:
          nums[l], nums[r] = (nums[r], nums[l])
          l += 1
          r -= 1

  def run_case(nums):
      next_permutation(nums)
      return nums
fixtures:
  - id: lc_31_0
    name: "Input [1, 3, 2]"
    args: [[1, 3, 2]]
    expected: [2, 1, 3]
    comparator_id: exact_equal
  - id: lc_31_1
    name: "Input [3, 2, 1]"
    args: [[3, 2, 1]]
    expected: [1, 2, 3]
    comparator_id: exact_equal
  - id: lc_31_2
    name: "Input [1, 1, 5]"
    args: [[1, 1, 5]]
    expected: [1, 5, 1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.techniques
    title: "Next Permutation · correctness"
    criteria:
      - "Advance to the next lexicographic arrangement, wrapping the greatest arrangement back to the least. Modify the input in place. Tests inspect the result."
  - id: reasoning
    skill_id: algo.techniques
    title: Explain the invariant and cost
    criteria:
      - "Find the last ascent. Swap its left value with the rightmost greater one and reverse the suffix. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Next Permutation on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Find the last ascent. Swap its left value with the rightmost greater one and reverse the suffix."
---

# 31. Next Permutation

Advance to the next lexicographic arrangement, wrapping the greatest arrangement back to the least. Modify the input in place. Tests inspect the result.

Implement `next_permutation(nums)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 3, 2]` → `[2, 1, 3]`
- `[3, 2, 1]` → `[1, 2, 3]`
