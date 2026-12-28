---
card_id: algo.edit_distance
slug: edit-distance
type: leetcode
title: "Edit Distance"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-72", "多维动态规划", "编辑距离", "edit-distance", "string", "dynamic-programming"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.multidimensional_dp]
task_key: algo.edit_distance
entrypoint: edit_distance
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def edit_distance(a, b):
      raise NotImplementedError
solution_code: |
  def edit_distance(a, b):
      dp = list(range(len(b) + 1))
      for i, x in enumerate(a, 1):
          row = [i]
          for j, y in enumerate(b, 1):
              row.append(min(dp[j] + 1, row[-1] + 1, dp[j - 1] + (x != y)))
          dp = row
      return dp[-1]
fixtures:
  - id: lc_72_0
    name: "Input \"horse\", \"ros\""
    args: ["horse", "ros"]
    expected: 3
    comparator_id: exact_equal
  - id: lc_72_1
    name: "Input \"\", \"abc\""
    args: ["", "abc"]
    expected: 3
    comparator_id: exact_equal
  - id: lc_72_2
    name: "Input \"bag\", \"bag\""
    args: ["bag", "bag"]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.multidimensional_dp
    title: "Edit Distance · correctness"
    criteria:
      - "Return the fewest single-character insertions, deletions and substitutions needed to transform a into b."
  - id: reasoning
    skill_id: algo.multidimensional_dp
    title: Explain the invariant and cost
    criteria:
      - "Compare the three operations on prefixes. Empty-prefix costs equal the other prefix length. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Edit Distance on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Compare the three operations on prefixes. Empty-prefix costs equal the other prefix length."
---

# 72. Edit Distance

Return the fewest single-character insertions, deletions and substitutions needed to transform a into b.

Implement `edit_distance(a, b)`.

## Examples

- `"horse", "ros"` → `3`
- `"", "abc"` → `3`
