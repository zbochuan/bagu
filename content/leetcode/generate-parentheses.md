---
card_id: algo.generate_parentheses
slug: generate-parentheses
type: leetcode
title: "Generate Parentheses"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-22", "回溯", "括号生成", "generate-parentheses", "string", "dynamic-programming", "backtracking", "bracket-sequences"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.backtracking]
task_key: algo.generate_parentheses
entrypoint: generate_parentheses
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def generate_parentheses(n):
      raise NotImplementedError
solution_code: |
  def generate_parentheses(n):
      out = []

      def visit(s, l, r):
          if r == n:
              out.append(s)
          if l < n:
              visit(s + '(', l + 1, r)
          if r < l:
              visit(s + ')', l, r + 1)
      visit('', 0, 0)
      return out
fixtures:
  - id: lc_22_0
    name: "Input 2"
    args: [2]
    expected: ["(())", "()()"]
    comparator_id: unordered_equal
  - id: lc_22_1
    name: "Input 1"
    args: [1]
    expected: ["()"]
    comparator_id: unordered_equal
  - id: lc_22_2
    name: "Input 3"
    args: [3]
    expected: ["((()))", "(()())", "(())()", "()(())", "()()()"]
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.backtracking
    title: "Generate Parentheses · correctness"
    criteria:
      - "Produce every balanced string containing n pairs of parentheses. Order is free."
  - id: reasoning
    skill_id: algo.backtracking
    title: Explain the invariant and cost
    criteria:
      - "A closing parenthesis is valid only when an unmatched opening remains. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Generate Parentheses on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "A closing parenthesis is valid only when an unmatched opening remains."
---

# 22. Generate Parentheses

Produce every balanced string containing n pairs of parentheses. Order is free.

Implement `generate_parentheses(n)`.

## Examples

- `2` → `["(())", "()()"]`
- `1` → `["()"]`
