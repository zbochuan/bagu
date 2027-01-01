---
card_id: algo.longest_valid_parentheses
slug: longest-valid-parentheses
type: leetcode
title: "Longest Valid Parentheses"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-32", "动态规划", "最长有效括号", "longest-valid-parentheses", "stack", "string", "dynamic-programming", "bracket-sequences"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.longest_valid_parentheses
entrypoint: longest_valid_parentheses
time_budget_min: 35
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def longest_valid_parentheses(s):
      raise NotImplementedError
solution_code: |
  def longest_valid_parentheses(s):
      stack = [-1]
      best = 0
      for i, c in enumerate(s):
          if c == '(':
              stack.append(i)
          else:
              stack.pop()
              if stack:
                  best = max(best, i - stack[-1])
              else:
                  stack.append(i)
      return best
fixtures:
  - id: lc_32_0
    name: "Input \")()())\""
    args: [")()())"]
    expected: 4
    comparator_id: exact_equal
  - id: lc_32_1
    name: "Input \"\""
    args: [""]
    expected: 0
    comparator_id: exact_equal
  - id: lc_32_2
    name: "Input \"(()())\""
    args: ["(()())"]
    expected: 6
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Longest Valid Parentheses · correctness"
    criteria:
      - "Find the length of the longest contiguous balanced substring of round parentheses."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Keep unmatched opening positions above a sentinel marking the last invalid boundary. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "In )()()), which four characters form the longest valid substring? Explain how your code avoids extending across an unmatched closing parenthesis."
hints:
  - tier: intuition
    content: "Keep unmatched opening positions above a sentinel marking the last invalid boundary."
---

# 32. Longest Valid Parentheses

Find the length of the longest contiguous balanced substring of round parentheses.

Implement `longest_valid_parentheses(s)`.

## Examples

- `")()())"` → `4`
- `""` → `0`
