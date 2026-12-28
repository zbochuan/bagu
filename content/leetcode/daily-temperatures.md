---
card_id: algo.daily_temperatures
slug: daily-temperatures
type: leetcode
title: "Daily Temperatures"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-739", "栈", "每日温度", "daily-temperatures", "stack", "array", "monotonic-stack"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.stack]
task_key: algo.daily_temperatures
entrypoint: daily_temperatures
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def daily_temperatures(temps):
      raise NotImplementedError
solution_code: |
  def daily_temperatures(temps):
      out = [0] * len(temps)
      stack = []
      for i, x in enumerate(temps):
          while stack and temps[stack[-1]] < x:
              j = stack.pop()
              out[j] = i - j
          stack.append(i)
      return out
fixtures:
  - id: lc_739_0
    name: "Input [20, 18, 20, 22]"
    args: [[20, 18, 20, 22]]
    expected: [3, 1, 1, 0]
    comparator_id: exact_equal
  - id: lc_739_1
    name: "Input [5, 5]"
    args: [[5, 5]]
    expected: [0, 0]
    comparator_id: exact_equal
  - id: lc_739_2
    name: "Input [3, 2, 1]"
    args: [[3, 2, 1]]
    expected: [0, 0, 0]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.stack
    title: "Daily Temperatures · correctness"
    criteria:
      - "For each day, report the distance to the next strictly warmer day, or zero if there is none."
  - id: reasoning
    skill_id: algo.stack
    title: Explain the invariant and cost
    criteria:
      - "Keep indices still waiting for a warmer day in a decreasing stack. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Daily Temperatures on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Keep indices still waiting for a warmer day in a decreasing stack."
---

# 739. Daily Temperatures

For each day, report the distance to the next strictly warmer day, or zero if there is none.

Implement `daily_temperatures(temps)`.

## Examples

- `[20, 18, 20, 22]` → `[3, 1, 1, 0]`
- `[5, 5]` → `[0, 0]`
