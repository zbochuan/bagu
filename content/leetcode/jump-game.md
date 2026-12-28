---
card_id: algo.can_jump
slug: jump-game
type: leetcode
title: "Jump Game"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-55", "贪心算法", "跳跃游戏", "jump-game", "greedy", "array", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.greedy]
task_key: algo.can_jump
entrypoint: can_jump
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def can_jump(nums):
      raise NotImplementedError
solution_code: |
  def can_jump(nums):
      end = 0
      for i, x in enumerate(nums):
          if i > end:
              return False
          end = max(end, i + x)
      return True
fixtures:
  - id: lc_55_0
    name: "Input [2, 0, 2, 0]"
    args: [[2, 0, 2, 0]]
    expected: true
    comparator_id: exact_equal
  - id: lc_55_1
    name: "Input [1, 0, 2]"
    args: [[1, 0, 2]]
    expected: false
    comparator_id: exact_equal
  - id: lc_55_2
    name: "Input [0]"
    args: [[0]]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.greedy
    title: "Jump Game · correctness"
    criteria:
      - "Start at index zero. Each nonnegative number limits the length of a forward jump from that position. Can you reach the last index?"
  - id: reasoning
    skill_id: algo.greedy
    title: Explain the invariant and cost
    criteria:
      - "Track the farthest reachable position and stop at the first gap. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Jump Game on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Track the farthest reachable position and stop at the first gap."
---

# 55. Jump Game

Start at index zero. Each nonnegative number limits the length of a forward jump from that position. Can you reach the last index?

Implement `can_jump(nums)`.

## Examples

- `[2, 0, 2, 0]` → `true`
- `[1, 0, 2]` → `false`
