---
card_id: algo.partition
slug: palindrome-partitioning
type: leetcode
title: "Palindrome Partitioning"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-131", "回溯", "分割回文串", "palindrome-partitioning", "string", "dynamic-programming", "backtracking"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.partition
entrypoint: partition
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def partition(s):
      raise NotImplementedError
solution_code: |
  def partition(s):
      if not s:
          return [[]]
      out = []
      for i in range(1, len(s) + 1):
          part = s[:i]
          if part == part[::-1]:
              out.extend(([part] + rest for rest in partition(s[i:])))
      return out
fixtures:
  - id: lc_131_0
    name: "Input \"aab\""
    args: ["aab"]
    expected: [["a", "a", "b"], ["aa", "b"]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
  - id: lc_131_1
    name: "Input \"x\""
    args: ["x"]
    expected: [["x"]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
  - id: lc_131_2
    name: "Input \"aba\""
    args: ["aba"]
    expected: [["a", "b", "a"], ["aba"]]
    comparator_id: unordered_equal
    comparator_config: {inner_unordered: false}
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Palindrome Partitioning · correctness"
    criteria:
      - "Split s into palindromic pieces in every possible way. Keep pieces in their original order."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Choose a palindromic prefix and recurse on the remaining suffix. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Palindrome Partitioning on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Choose a palindromic prefix and recurse on the remaining suffix."
---

# 131. Palindrome Partitioning

Split s into palindromic pieces in every possible way. Keep pieces in their original order.

Implement `partition(s)`.

## Examples

- `"aab"` → `[["a", "a", "b"], ["aa", "b"]]`
- `"x"` → `[["x"]]`
