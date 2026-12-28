---
card_id: algo.max_product
slug: maximum-product-subarray
type: leetcode
title: "Maximum Product Subarray"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-152", "动态规划", "乘积最大子数组", "maximum-product-subarray", "array", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.max_product
entrypoint: max_product
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def max_product(nums):
      raise NotImplementedError
solution_code: |
  def max_product(nums):
      lo = hi = best = nums[0]
      for x in nums[1:]:
          options = (x, x * lo, x * hi)
          lo, hi = (min(options), max(options))
          best = max(best, hi)
      return best
fixtures:
  - id: lc_152_0
    name: "Input [-2, 3, -4]"
    args: [[-2, 3, -4]]
    expected: 24
    comparator_id: exact_equal
  - id: lc_152_1
    name: "Input [-1, 0, -2]"
    args: [[-1, 0, -2]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_152_2
    name: "Input [-4]"
    args: [[-4]]
    expected: -4
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Maximum Product Subarray · correctness"
    criteria:
      - "Return the largest product of a nonempty contiguous slice. The input is nonempty."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "A negative factor may turn the smallest product into the largest one. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Maximum Product Subarray on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "A negative factor may turn the smallest product into the largest one."
---

# 152. Maximum Product Subarray

Return the largest product of a nonempty contiguous slice. The input is nonempty.

Implement `max_product(nums)`.

## Examples

- `[-2, 3, -4]` → `24`
- `[-1, 0, -2]` → `0`
