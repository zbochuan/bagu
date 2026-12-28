---
card_id: algo.subarray_sum
slug: subarray-sum-equals-k
type: leetcode
title: "Subarray Sum Equals K"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-560", "子串", "和为 K 的子数组", "subarray-sum-equals-k", "array", "hash-table", "prefix-sum"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.subarray]
task_key: algo.subarray_sum
entrypoint: subarray_sum
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def subarray_sum(nums, k):
      raise NotImplementedError
solution_code: |
  def subarray_sum(nums, k):
      freq = {0: 1}
      total = answer = 0
      for x in nums:
          total += x
          answer += freq.get(total - k, 0)
          freq[total] = freq.get(total, 0) + 1
      return answer
fixtures:
  - id: lc_560_0
    name: "Input [2, -1, 1, 2], 2"
    args: [[2, -1, 1, 2], 2]
    expected: 4
    comparator_id: exact_equal
  - id: lc_560_1
    name: "Input [0, 0], 0"
    args: [[0, 0], 0]
    expected: 3
    comparator_id: exact_equal
  - id: lc_560_2
    name: "Input [1], 2"
    args: [[1], 2]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.subarray
    title: "Subarray Sum Equals K · correctness"
    criteria:
      - "Count nonempty contiguous ranges summing to k. Values may be negative."
  - id: reasoning
    skill_id: algo.subarray
    title: Explain the invariant and cost
    criteria:
      - "How many earlier prefix sums differ from the current sum by k? Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Subarray Sum Equals K on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "How many earlier prefix sums differ from the current sum by k?"
---

# 560. Subarray Sum Equals K

Count nonempty contiguous ranges summing to k. Values may be negative.

Implement `subarray_sum(nums, k)`.

## Examples

- `[2, -1, 1, 2], 2` → `4`
- `[0, 0], 0` → `3`
