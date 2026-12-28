---
card_id: algo.valid_brackets
slug: valid-parentheses
type: leetcode
title: "Valid Parentheses"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-20", "栈", "有效的括号", "valid-parentheses", "stack", "string", "bracket-sequences"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.stack]
task_key: algo.valid_brackets
entrypoint: valid_brackets
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def valid_brackets(s):
      raise NotImplementedError
solution_code: |
  def valid_brackets(s):
      stack = []
      pairs = {')': '(', ']': '[', '}': '{'}
      for c in s:
          if c not in pairs:
              stack.append(c)
          elif not stack or stack.pop() != pairs[c]:
              return False
      return not stack
fixtures:
  - id: lc_20_0
    name: "Input \"([]){}\""
    args: ["([]){}"]
    expected: true
    comparator_id: exact_equal
  - id: lc_20_1
    name: "Input \"([)]\""
    args: ["([)]"]
    expected: false
    comparator_id: exact_equal
  - id: lc_20_2
    name: "Input \"(\""
    args: ["("]
    expected: false
    comparator_id: exact_equal
  - id: lc_20_3
    name: "Input \"]\""
    args: ["]"]
    expected: false
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.stack
    title: "Valid Parentheses · correctness"
    criteria:
      - "Check whether the string of round, square and curly brackets is properly matched and nested."
  - id: reasoning
    skill_id: algo.stack
    title: Explain the invariant and cost
    criteria:
      - "The next closing character must match the last unmatched opening. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Valid Parentheses on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "The next closing character must match the last unmatched opening."
---

# 20. Valid Parentheses

Check whether the string of round, square and curly brackets is properly matched and nested.

Implement `valid_brackets(s)`.

## Examples

- `"([]){}"` → `true`
- `"([)]"` → `false`
