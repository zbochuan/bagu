---
card_id: algo.find_anagrams
slug: find-all-anagrams-in-a-string
type: leetcode
title: "Find All Anagrams in a String"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-438", "滑动窗口", "找到字符串中所有字母异位词", "find-all-anagrams-in-a-string", "hash-table", "string", "sliding-window"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.sliding_window]
task_key: algo.find_anagrams
entrypoint: find_anagrams
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def find_anagrams(s, p):
      raise NotImplementedError
solution_code: |
  def find_anagrams(s, p):
      from collections import Counter
      want = Counter(p)
      seen = Counter()
      out = []
      for i, c in enumerate(s):
          seen[c] += 1
          if i >= len(p):
              seen[s[i - len(p)]] -= 1
          if seen == want:
              out.append(i - len(p) + 1)
      return out
fixtures:
  - id: lc_438_0
    name: "Input \"abcab\", \"ba\""
    args: ["abcab", "ba"]
    expected: [0, 3]
    comparator_id: unordered_equal
  - id: lc_438_1
    name: "Input \"aaaa\", \"aa\""
    args: ["aaaa", "aa"]
    expected: [0, 1, 2]
    comparator_id: unordered_equal
  - id: lc_438_2
    name: "Input \"a\", \"ab\""
    args: ["a", "ab"]
    expected: []
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.sliding_window
    title: "Find All Anagrams in a String · correctness"
    criteria:
      - "Return every zero-based start of a substring of s with the same letter counts as nonempty p. Overlaps are allowed."
  - id: reasoning
    skill_id: algo.sliding_window
    title: Explain the invariant and cost
    criteria:
      - "Maintain counts in a fixed-width window. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Find All Anagrams in a String on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Maintain counts in a fixed-width window."
---

# 438. Find All Anagrams in a String

Return every zero-based start of a substring of s with the same letter counts as nonempty p. Overlaps are allowed.

Implement `find_anagrams(s, p)`.

## Examples

- `"abcab", "ba"` → `[0, 3]`
- `"aaaa", "aa"` → `[0, 1, 2]`
