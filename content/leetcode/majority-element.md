---
card_id: algo.majority_element
slug: majority-element
type: leetcode
title: "Majority Element"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-169", "技巧", "多数元素", "majority-element", "array", "hash-table", "divide-and-conquer", "counting", "sorting", "boyer-moore-majority-vote-algorithm"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.techniques]
task_key: algo.majority_element
entrypoint: majority_element
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def majority_element(nums):
      raise NotImplementedError
solution_code: |
  def majority_element(nums):
      count = 0
      for x in nums:
          if not count:
              candidate = x
          count += 1 if candidate == x else -1
      return candidate
fixtures:
  - id: lc_169_0
    name: "Input [2, 1, 2]"
    args: [[2, 1, 2]]
    expected: 2
    comparator_id: exact_equal
  - id: lc_169_1
    name: "Input [3]"
    args: [[3]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_169_2
    name: "Input [2, 1, 1, 1, 2]"
    args: [[2, 1, 1, 1, 2]]
    expected: 1
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.techniques
    title: "Majority Element · correctness"
    criteria:
      - "Return the element appearing more than half the time. Such an element is guaranteed."
  - id: reasoning
    skill_id: algo.techniques
    title: Explain the invariant and cost
    criteria:
      - "Cancel pairs of different values. The majority survives. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Majority Element on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Cancel pairs of different values. The majority survives."
---

# 169. Majority Element

Return the element appearing more than half the time. Such an element is guaranteed.

Implement `majority_element(nums)`.

## Examples

- `[2, 1, 2]` → `2`
- `[3]` → `3`
