---
card_id: algo.length_of_longest_substring
slug: longest-substring-without-repeating-characters
type: leetcode
title: "Longest Substring Without Repeating Characters"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-3", "滑动窗口", "无重复字符的最长子串", "longest-substring-without-repeating-characters", "hash-table", "string", "sliding-window"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.sliding_window]
task_key: algo.length_of_longest_substring
entrypoint: length_of_longest_substring
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def length_of_longest_substring(s):
      raise NotImplementedError
solution_code: |
  def length_of_longest_substring(s):
      last = {}
      left = best = 0
      for i, c in enumerate(s):
          left = max(left, last.get(c, -1) + 1)
          last[c] = i
          best = max(best, i - left + 1)
      return best
fixtures:
  - id: lc_3_0
    name: "Input \"abcaef\""
    args: ["abcaef"]
    expected: 5
    comparator_id: exact_equal
  - id: lc_3_1
    name: "Input \"abba\""
    args: ["abba"]
    expected: 2
    comparator_id: exact_equal
  - id: lc_3_2
    name: "Input \"\""
    args: [""]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.sliding_window
    title: "Longest Substring Without Repeating Characters · correctness"
    criteria:
      - "Return the maximum length of a contiguous substring containing no repeated characters."
  - id: reasoning
    skill_id: algo.sliding_window
    title: Explain the invariant and cost
    criteria:
      - "When a character repeats, never move the left boundary backwards. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Longest Substring Without Repeating Characters on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "When a character repeats, never move the left boundary backwards."
---

# 3. Longest Substring Without Repeating Characters

Return the maximum length of a contiguous substring containing no repeated characters.

Implement `length_of_longest_substring(s)`.

## Examples

- `"abcaef"` → `5`
- `"abba"` → `2`
