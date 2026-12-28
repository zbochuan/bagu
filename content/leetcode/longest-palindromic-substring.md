---
card_id: algo.longest_palindrome
slug: longest-palindromic-substring
type: leetcode
title: "Longest Palindromic Substring"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-5", "多维动态规划", "最长回文子串", "longest-palindromic-substring", "two-pointers", "string", "dynamic-programming", "manacher"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.multidimensional_dp]
task_key: algo.longest_palindrome
entrypoint: longest_palindrome
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def longest_palindrome(s):
      raise NotImplementedError
solution_code: |
  def longest_palindrome(s):
      start = size = 0
      for i in range(len(s)):
          for l, r in [(i, i), (i, i + 1)]:
              while l >= 0 and r < len(s) and (s[l] == s[r]):
                  if r - l + 1 > size:
                      start, size = (l, r - l + 1)
                  l -= 1
                  r += 1
      return s[start:start + size]
fixtures:
  - id: lc_5_0
    name: "Input \"cbbd\""
    args: ["cbbd"]
    expected: "bb"
    comparator_id: exact_equal
  - id: lc_5_1
    name: "Input \"abaq\""
    args: ["abaq"]
    expected: "aba"
    comparator_id: exact_equal
  - id: lc_5_2
    name: "Input \"abc\""
    args: ["abc"]
    expected: "a"
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.multidimensional_dp
    title: "Longest Palindromic Substring · correctness"
    criteria:
      - "Return a longest contiguous palindrome. For deterministic local tests choose the earliest start on ties."
  - id: reasoning
    skill_id: algo.multidimensional_dp
    title: Explain the invariant and cost
    criteria:
      - "Expand around every character and every gap to cover both parities. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Longest Palindromic Substring on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Expand around every character and every gap to cover both parities."
---

# 5. Longest Palindromic Substring

Return a longest contiguous palindrome. For deterministic local tests choose the earliest start on ties.

Implement `longest_palindrome(s)`.

## Examples

- `"cbbd"` → `"bb"`
- `"abaq"` → `"aba"`
