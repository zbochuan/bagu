---
card_id: algo.min_window
slug: minimum-window-substring
type: leetcode
title: "Minimum Window Substring"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-76", "子串", "最小覆盖子串", "minimum-window-substring", "hash-table", "string", "sliding-window"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.subarray]
task_key: algo.min_window
entrypoint: min_window
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def min_window(s, t):
      raise NotImplementedError
solution_code: |
  def min_window(s, t):
      from collections import Counter
      need = Counter(t)
      missing = len(t)
      l = 0
      best = (0, len(s) + 1)
      for r, c in enumerate(s, 1):
          if need[c] > 0:
              missing -= 1
          need[c] -= 1
          while not missing:
              if r - l < best[1] - best[0]:
                  best = (l, r)
              need[s[l]] += 1
              if need[s[l]] > 0:
                  missing += 1
              l += 1
      return s[best[0]:best[1]] if best[1] <= len(s) else ''
fixtures:
  - id: lc_76_0
    name: "Input \"bcaaeb\", \"aab\""
    args: ["bcaaeb", "aab"]
    expected: "bcaa"
    comparator_id: exact_equal
  - id: lc_76_1
    name: "Input \"abc\", \"zz\""
    args: ["abc", "zz"]
    expected: ""
    comparator_id: exact_equal
  - id: lc_76_2
    name: "Input \"xxbcab\", \"ab\""
    args: ["xxbcab", "ab"]
    expected: "ab"
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.subarray
    title: "Minimum Window Substring · correctness"
    criteria:
      - "Find the shortest substring of s covering all characters of nonempty t with multiplicity. Return the earliest tie or an empty string if impossible."
  - id: reasoning
    skill_id: algo.subarray
    title: Explain the invariant and cost
    criteria:
      - "Track the number of missing characters and shrink only while coverage is complete. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Minimum Window Substring on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Track the number of missing characters and shrink only while coverage is complete."
---

# 76. Minimum Window Substring

Find the shortest substring of s covering all characters of nonempty t with multiplicity. Return the earliest tie or an empty string if impossible.

Implement `min_window(s, t)`.

## Examples

- `"bcaaeb", "aab"` → `"bcaa"`
- `"abc", "zz"` → `""`
