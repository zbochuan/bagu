---
card_id: algo.max_profit
slug: best-time-to-buy-and-sell-stock
type: leetcode
title: "Best Time to Buy and Sell Stock"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-121", "贪心算法", "买卖股票的最佳时机", "best-time-to-buy-and-sell-stock", "array", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.greedy]
task_key: algo.max_profit
entrypoint: max_profit
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def max_profit(prices):
      raise NotImplementedError
solution_code: |
  def max_profit(prices):
      low = float('inf')
      best = 0
      for p in prices:
          low = min(low, p)
          best = max(best, p - low)
      return best
fixtures:
  - id: lc_121_0
    name: "Input [6, 2, 5, 1, 3]"
    args: [[6, 2, 5, 1, 3]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_121_1
    name: "Input [4, 3, 1]"
    args: [[4, 3, 1]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_121_2
    name: "Input [5]"
    args: [[5]]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.greedy
    title: "Best Time to Buy and Sell Stock · correctness"
    criteria:
      - "Buy once and sell on a later day. Return the best possible profit, or zero if skipping is optimal."
  - id: reasoning
    skill_id: algo.greedy
    title: Explain the invariant and cost
    criteria:
      - "Maintain the cheapest earlier price while considering each sale. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Best Time to Buy and Sell Stock on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Maintain the cheapest earlier price while considering each sale."
---

# 121. Best Time to Buy and Sell Stock

Buy once and sell on a later day. Return the best possible profit, or zero if skipping is optimal.

Implement `max_profit(prices)`.

## Examples

- `[6, 2, 5, 1, 3]` → `3`
- `[4, 3, 1]` → `0`
