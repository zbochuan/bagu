---
card_id: algo.min_stack
slug: min-stack
type: leetcode
title: "Min Stack"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-155", "栈", "最小栈", "min-stack", "stack", "design"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.stack]
task_key: algo.min_stack
entrypoint: min_stack
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def min_stack(ops):
      raise NotImplementedError
solution_code: |
  def min_stack(ops):
      stack = []
      out = []
      for op, *args in ops:
          if op == 'push':
              x = args[0]
              stack.append((x, min(x, stack[-1][1]) if stack else x))
          elif op == 'pop':
              stack.pop()
          elif op == 'top':
              out.append(stack[-1][0])
          else:
              out.append(stack[-1][1])
      return out
fixtures:
  - id: lc_155_0
    name: "Input [[\"push\", 3], [\"push\", 1], [\"getMin\"], [\"pop\"], [\"top\"], [\"getMin\"]]"
    args: [[["push", 3], ["push", 1], ["getMin"], ["pop"], ["top"], ["getMin"]]]
    expected: [1, 3, 3]
    comparator_id: exact_equal
  - id: lc_155_1
    name: "Input [[\"push\", -1], [\"top\"]]"
    args: [[["push", -1], ["top"]]]
    expected: [-1]
    comparator_id: exact_equal
  - id: lc_155_2
    name: "Input [[\"push\", 1], [\"push\", 1], [\"pop\"], [\"getMin\"]]"
    args: [[["push", 1], ["push", 1], ["pop"], ["getMin"]]]
    expected: [1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.stack
    title: "Min Stack · correctness"
    criteria:
      - "Implement constant-time push, pop, top and getMin for valid operations. Return only top and getMin results, in order."
  - id: reasoning
    skill_id: algo.stack
    title: Explain the invariant and cost
    criteria:
      - "Save the minimum so far alongside each pushed value. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Min Stack on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Save the minimum so far alongside each pushed value."
---

# 155. Min Stack

Implement constant-time push, pop, top and getMin for valid operations. Return only top and getMin results, in order.

Implement `min_stack(ops)`.

## Examples

- `[["push", 3], ["push", 1], ["getMin"], ["pop"], ["top"], ["getMin"]]` → `[1, 3, 3]`
- `[["push", -1], ["top"]]` → `[-1]`
