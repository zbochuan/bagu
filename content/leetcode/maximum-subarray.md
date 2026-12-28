---
card_id: algo.max_subarray
slug: maximum-subarray
type: leetcode
title: "Maximum Subarray"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-53", "普通数组", "最大子数组和", "maximum-subarray", "array", "divide-and-conquer", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.array]
task_key: algo.max_subarray
entrypoint: max_subarray
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def max_subarray(nums):
      raise NotImplementedError
solution_code: |
  def max_subarray(nums):
      cur = best = nums[0]
      for x in nums[1:]:
          cur = max(x, cur + x)
          best = max(best, cur)
      return best
fixtures:
  - id: lc_53_0
    name: "Input [3, -5, 4, -1, 3]"
    args: [[3, -5, 4, -1, 3]]
    expected: 6
    comparator_id: exact_equal
  - id: lc_53_1
    name: "Input [-3, -1]"
    args: [[-3, -1]]
    expected: -1
    comparator_id: exact_equal
  - id: lc_53_2
    name: "Input [4]"
    args: [[4]]
    expected: 4
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.array
    title: "Maximum Subarray · correctness"
    criteria:
      - "Return the largest sum of a nonempty contiguous slice of a nonempty array."
  - id: reasoning
    skill_id: algo.array
    title: Explain the invariant and cost
    criteria:
      - "Compare starting over at this element with extending the best slice ending one step earlier. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Maximum Subarray on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Compare starting over at this element with extending the best slice ending one step earlier."
---

# 53. Maximum Subarray

Return the largest sum of a nonempty contiguous slice of a nonempty array.

Implement `max_subarray(nums)`.

## Examples

- `[3, -5, 4, -1, 3]` → `6`
- `[-3, -1]` → `-1`
