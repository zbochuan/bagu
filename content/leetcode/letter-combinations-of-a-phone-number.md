---
card_id: algo.letter_combinations
slug: letter-combinations-of-a-phone-number
type: leetcode
title: "Letter Combinations of a Phone Number"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-17", "回溯", "电话号码的字母组合", "letter-combinations-of-a-phone-number", "hash-table", "string", "backtracking"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.letter_combinations
entrypoint: letter_combinations
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def letter_combinations(digits):
      raise NotImplementedError
solution_code: |
  def letter_combinations(digits):
      keys = ['abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz']
      out = [''] if digits else []
      for d in digits:
          out = [s + c for s in out for c in keys[int(d) - 2]]
      return out
fixtures:
  - id: lc_17_0
    name: "Input \"23\""
    args: ["23"]
    expected: ["ad", "ae", "af", "bd", "be", "bf", "cd", "ce", "cf"]
    comparator_id: unordered_equal
  - id: lc_17_1
    name: "Input \"\""
    args: [""]
    expected: []
    comparator_id: unordered_equal
  - id: lc_17_2
    name: "Input \"9\""
    args: ["9"]
    expected: ["w", "x", "y", "z"]
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Letter Combinations of a Phone Number · correctness"
    criteria:
      - "Expand digits 2 through 9 to all strings on a telephone keypad (abc, def, ghi, jkl, mno, pqrs, tuv, wxyz). Empty input returns an empty list."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "Extend every existing prefix with each letter of the next key. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For digits 23 there are nine combinations. How does replacing 3 with 7 change the count, and why does each prefix contribute the same number of results?"
hints:
  - tier: intuition
    content: "Extend every existing prefix with each letter of the next key."
---

# 17. Letter Combinations of a Phone Number

Expand digits 2 through 9 to all strings on a telephone keypad (abc, def, ghi, jkl, mno, pqrs, tuv, wxyz). Empty input returns an empty list.

Implement `letter_combinations(digits)`.

## Examples

- `"23"` → `["ad", "ae", "af", "bd", "be", "bf", "cd", "ce", "cf"]`
- `""` → `[]`
