---
card_id: drill.python_count_pairs
slug: drill-python-count-pairs
type: syntax_drill
title: Count Pairs With a Target Sum
domain: algorithms
difficulty: easy
tags: [syntax-drill, python, counting, pairs]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [python.dicts_lookup, python.collections_mapping]
task_key: drill.python_count_pairs
entrypoint: count_pairs
time_budget_min: 3
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def count_pairs(nums, target):
      raise NotImplementedError
solution_code: |
  def count_pairs(nums, target):
      frequencies = {}
      pairs = 0
      for x in nums:
          pairs += frequencies.get(target - x, 0)
          frequencies[x] = frequencies.get(x, 0) + 1
      return pairs
fixtures:
  - id: pairs_repeats
    name: Three matching positions
    args: [[3, 3, 3], 6]
    expected: 3
    comparator_id: exact_equal
  - id: pairs_interleaved
    name: Interleaved values
    args: [[1, 5, 1, 5], 6]
    expected: 4
    comparator_id: exact_equal
  - id: pairs_signed
    name: Negative and positive integers
    args: [[-2, -1, 1, 0, 1], -1]
    expected: 3
    comparator_id: exact_equal
  - id: pairs_single
    name: Only one position
    args: [[3], 6]
    expected: 0
    comparator_id: exact_equal
  - id: pairs_empty
    name: Empty input
    args: [[], 0]
    expected: 0
    comparator_id: exact_equal
  - id: pairs_zero
    name: Repeated zeros
    args: [[0, 0, 0, 0], 0]
    expected: 6
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: python.dicts_lookup
    title: Count each pair of distinct positions once
    criteria:
      - Return the number of valid pairs, including repeated values, without pairing any position with itself.
  - id: frequency
    skill_id: python.collections_mapping
    title: Track the number of matching positions
    criteria:
      - Explain why storing just one position per value loses matches. Show how the counts account for duplicates in expected linear time.
hints:
  - tier: intuition
    content: At the last 3 in [3, 3, 3], how many earlier positions could complete a pair?
  - tier: key_api
    content: "Use frequencies.get(value, 0) to read the count of a value that may be absent."
  - tier: pseudocode
    content: For each value, add the count of earlier complements to the total. Then increment the count of the current value.
---

# Count Pairs With a Target Sum

Implement `count_pairs(nums, target)`. Given a list of integers, return the **number** of index pairs `i < j` whose values sum to `target`. Equal values at different positions count separately. Return zero when no pair exists. Aim for linear time.

## Examples

- `[3, 3, 3], 6` → `3`. The pairs are `(0, 1)`, `(0, 2)` and `(1, 2)`.
- `[1, 5, 1, 5], 6` → `4`.
