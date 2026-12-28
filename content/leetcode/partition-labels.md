---
card_id: algo.partition_labels
slug: partition-labels
type: leetcode
title: "Partition Labels"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-763", "贪心算法", "划分字母区间", "partition-labels", "greedy", "hash-table", "two-pointers", "string"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.greedy]
task_key: algo.partition_labels
entrypoint: partition_labels
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def partition_labels(s):
      raise NotImplementedError
solution_code: |
  def partition_labels(s):
      last = {c: i for i, c in enumerate(s)}
      start = end = 0
      out = []
      for i, c in enumerate(s):
          end = max(end, last[c])
          if i == end:
              out.append(i - start + 1)
              start = i + 1
      return out
fixtures:
  - id: lc_763_0
    name: "Input \"abaccd\""
    args: ["abaccd"]
    expected: [3, 2, 1]
    comparator_id: exact_equal
  - id: lc_763_1
    name: "Input \"aaa\""
    args: ["aaa"]
    expected: [3]
    comparator_id: exact_equal
  - id: lc_763_2
    name: "Input \"abc\""
    args: ["abc"]
    expected: [1, 1, 1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.greedy
    title: "Partition Labels · correctness"
    criteria:
      - "Split s into as many contiguous pieces as possible so each letter belongs to just one piece. Return their lengths."
  - id: reasoning
    skill_id: algo.greedy
    title: Explain the invariant and cost
    criteria:
      - "Extend the current piece through the last occurrence of each character encountered. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Partition Labels on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Extend the current piece through the last occurrence of each character encountered."
---

# 763. Partition Labels

Split s into as many contiguous pieces as possible so each letter belongs to just one piece. Return their lengths.

Implement `partition_labels(s)`.

## Examples

- `"abaccd"` → `[3, 2, 1]`
- `"aaa"` → `[3]`
