---
card_id: algo.single_number
slug: single-number
type: leetcode
title: "Single Number"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-136", "技巧", "只出现一次的数字", "single-number", "bit-manipulation", "array"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.techniques]
task_key: algo.single_number
entrypoint: single_number
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def single_number(nums):
      raise NotImplementedError
solution_code: |
  def single_number(nums):
      answer = 0
      for x in nums:
          answer ^= x
      return answer
fixtures:
  - id: lc_136_0
    name: "Input [4, 1, 4]"
    args: [[4, 1, 4]]
    expected: 1
    comparator_id: exact_equal
  - id: lc_136_1
    name: "Input [-2]"
    args: [[-2]]
    expected: -2
    comparator_id: exact_equal
  - id: lc_136_2
    name: "Input [1, 2, 1, 2, 0]"
    args: [[1, 2, 1, 2, 0]]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.techniques
    title: "Single Number · correctness"
    criteria:
      - "Every integer occurs twice except one. Return the unpaired value using constant extra space."
  - id: reasoning
    skill_id: algo.techniques
    title: Explain the invariant and cost
    criteria:
      - "Which bitwise operation cancels equal operands? Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Single Number on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Which bitwise operation cancels equal operands?"
---

# 136. Single Number

Every integer occurs twice except one. Return the unpaired value using constant extra space.

Implement `single_number(nums)`.

## Examples

- `[4, 1, 4]` → `1`
- `[-2]` → `-2`
