---
card_id: algo.longest_common_subsequence
slug: longest-common-subsequence
type: leetcode
title: "Longest Common Subsequence"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-1143", "多维动态规划", "最长公共子序列", "longest-common-subsequence", "string", "dynamic-programming", "longest-common-subsequence"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.multidimensional_dp]
task_key: algo.longest_common_subsequence
entrypoint: longest_common_subsequence
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def longest_common_subsequence(a, b):
      raise NotImplementedError
solution_code: |
  def longest_common_subsequence(a, b):
      dp = [0] * (len(b) + 1)
      for x in a:
          row = [0]
          for j, y in enumerate(b):
              row.append(dp[j] + 1 if x == y else max(dp[j + 1], row[-1]))
          dp = row
      return dp[-1]
fixtures:
  - id: lc_1143_0
    name: "Input \"abcde\", \"ace\""
    args: ["abcde", "ace"]
    expected: 3
    comparator_id: exact_equal
  - id: lc_1143_1
    name: "Input \"x\", \"y\""
    args: ["x", "y"]
    expected: 0
    comparator_id: exact_equal
  - id: lc_1143_2
    name: "Input \"aa\", \"aaa\""
    args: ["aa", "aaa"]
    expected: 2
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.multidimensional_dp
    title: "Longest Common Subsequence · correctness"
    criteria:
      - "Find the maximum length of a sequence obtainable from both strings by deleting characters without changing order."
  - id: reasoning
    skill_id: algo.multidimensional_dp
    title: Explain the invariant and cost
    criteria:
      - "For matching final characters use the diagonal plus one. Otherwise consider dropping either character. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Longest Common Subsequence on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "For matching final characters use the diagonal plus one. Otherwise consider dropping either character."
---

# 1143. Longest Common Subsequence

Find the maximum length of a sequence obtainable from both strings by deleting characters without changing order.

Implement `longest_common_subsequence(a, b)`.

## Examples

- `"abcde", "ace"` → `3`
- `"x", "y"` → `0`
