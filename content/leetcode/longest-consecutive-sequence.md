---
card_id: algo.longest_consecutive
slug: longest-consecutive-sequence
type: leetcode
title: "Longest Consecutive Sequence"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-128", "哈希", "最长连续序列", "longest-consecutive-sequence", "union-find", "array", "hash-table"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.hash]
task_key: algo.longest_consecutive
entrypoint: longest_consecutive
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def longest_consecutive(nums):
      raise NotImplementedError
solution_code: |
  def longest_consecutive(nums):
      values = set(nums)
      best = 0
      for x in values:
          if x - 1 in values:
              continue
          end = x
          while end in values:
              end += 1
          best = max(best, end - x)
      return best
fixtures:
  - id: lc_128_0
    name: "Input [9, 4, 2, 3, 3]"
    args: [[9, 4, 2, 3, 3]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_128_1
    name: "Input []"
    args: [[]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_128_2
    name: "Input [-1, 0, 1]"
    args: [[-1, 0, 1]]
    expected: 3
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.hash
    title: "Longest Consecutive Sequence · correctness"
    criteria:
      - "Find the size of the longest run of distinct consecutive integers, regardless of input order. Aim for linear time."
  - id: reasoning
    skill_id: algo.hash
    title: Explain the invariant and cost
    criteria:
      - "Start a walk only if the previous integer is missing. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "In [9, 4, 2, 3, 3], why does the second 3 leave the length unchanged? How would you avoid scanning a long run repeatedly?"
hints:
  - tier: intuition
    content: "Start a walk only if the previous integer is missing."
---

# 128. Longest Consecutive Sequence

Find the size of the longest run of distinct consecutive integers, regardless of input order. Aim for linear time.

Implement `longest_consecutive(nums)`.

## Examples

- `[9, 4, 2, 3, 3]` → `3`
- `[]` → `0`
