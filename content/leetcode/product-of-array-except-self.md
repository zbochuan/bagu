---
card_id: algo.product_except_self
slug: product-of-array-except-self
type: leetcode
title: "Product of Array Except Self"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-238", "普通数组", "除了自身以外数组的乘积", "product-of-array-except-self", "array", "prefix-sum"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.array]
task_key: algo.product_except_self
entrypoint: product_except_self
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def product_except_self(nums):
      raise NotImplementedError
solution_code: |
  def product_except_self(nums):
      out = [1] * len(nums)
      p = 1
      for i, x in enumerate(nums):
          out[i] = p
          p *= x
      p = 1
      for i in reversed(range(len(nums))):
          out[i] *= p
          p *= nums[i]
      return out
fixtures:
  - id: lc_238_0
    name: "Input [2, 3, -4]"
    args: [[2, 3, -4]]
    expected: [-12, -8, 6]
    comparator_id: exact_equal
  - id: lc_238_1
    name: "Input [0, 2, 3]"
    args: [[0, 2, 3]]
    expected: [6, 0, 0]
    comparator_id: exact_equal
  - id: lc_238_2
    name: "Input [0, 0]"
    args: [[0, 0]]
    expected: [0, 0]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.array
    title: "Product of Array Except Self · correctness"
    criteria:
      - "For each position return the product of every other value. Use linear time without division."
  - id: reasoning
    skill_id: algo.array
    title: Explain the invariant and cost
    criteria:
      - "Accumulate the prefix into the output and multiply in the suffix on a reverse pass. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Product of Array Except Self on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Accumulate the prefix into the output and multiply in the suffix on a reverse pass."
---

# 238. Product of Array Except Self

For each position return the product of every other value. Use linear time without division.

Implement `product_except_self(nums)`.

## Examples

- `[2, 3, -4]` → `[-12, -8, 6]`
- `[0, 2, 3]` → `[6, 0, 0]`
