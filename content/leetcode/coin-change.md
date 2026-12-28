---
card_id: algo.coin_change
slug: coin-change
type: leetcode
title: "Coin Change"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-322", "动态规划", "零钱兑换", "coin-change", "breadth-first-search", "array", "dynamic-programming", "knapsack-problem", "complete-knapsack"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.coin_change
entrypoint: coin_change
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def coin_change(coins, amount):
      raise NotImplementedError
solution_code: |
  def coin_change(coins, amount):
      dp = [0] + [amount + 1] * amount
      for c in coins:
          for i in range(c, amount + 1):
              dp[i] = min(dp[i], dp[i - c] + 1)
      return dp[-1] if dp[-1] <= amount else -1
fixtures:
  - id: lc_322_0
    name: "Input [1, 3, 4], 6"
    args: [[1, 3, 4], 6]
    expected: 2
    comparator_id: exact_equal
  - id: lc_322_1
    name: "Input [2], 3"
    args: [[2], 3]
    expected: -1
    comparator_id: exact_equal
  - id: lc_322_2
    name: "Input [1], 0"
    args: [[1], 0]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Coin Change · correctness"
    criteria:
      - "With unlimited copies of each positive denomination, return the minimum number of coins for amount, or −1 if impossible."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Initialize zero cost at amount zero and mark all other amounts unreachable. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Coin Change on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Initialize zero cost at amount zero and mark all other amounts unreachable."
---

# 322. Coin Change

With unlimited copies of each positive denomination, return the minimum number of coins for amount, or −1 if impossible.

Implement `coin_change(coins, amount)`.

## Examples

- `[1, 3, 4], 6` → `2`
- `[2], 3` → `-1`
