---
card_id: algo.jump
slug: jump-game-ii
type: leetcode
title: "Jump Game II"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-45", "贪心算法", "跳跃游戏 II", "jump-game-ii", "greedy", "array", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.greedy]
task_key: algo.jump
entrypoint: jump
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def jump(nums):
      raise NotImplementedError
solution_code: |
  def jump(nums):
      steps = end = far = 0
      for i in range(len(nums) - 1):
          far = max(far, i + nums[i])
          if i == end:
              steps += 1
              end = far
      return steps
fixtures:
  - id: lc_45_0
    name: "Input [2, 3, 1, 1, 4]"
    args: [[2, 3, 1, 1, 4]]
    expected: 2
    comparator_id: exact_equal
  - id: lc_45_1
    name: "Input [0]"
    args: [[0]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_45_2
    name: "Input [1, 1, 1]"
    args: [[1, 1, 1]]
    expected: 2
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.greedy
    title: "Jump Game II · correctness"
    criteria:
      - "Starting at zero, find the minimum jumps to the last index. nums[i] is your maximum forward distance. A path exists."
  - id: reasoning
    skill_id: algo.greedy
    title: Explain the invariant and cost
    criteria:
      - "Scan one reachable range per jump, accumulating the next frontier. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Jump Game II on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Scan one reachable range per jump, accumulating the next frontier."
---

# 45. Jump Game II

Starting at zero, find the minimum jumps to the last index. nums[i] is your maximum forward distance. A path exists.

Implement `jump(nums)`.

## Examples

- `[2, 3, 1, 1, 4]` → `2`
- `[0]` → `0`
