---
card_id: pycourse.04_dicts_lookup
slug: pycourse-04-dicts-lookup
type: syntax_drill
title: "04 · Dictionaries & Fast Lookup (Two Sum)"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-04]
content_revision: 2
rubric_revision: 2
source: seed
skill_ids:
  - python.dicts_lookup
task_key: pycourse.04_dicts_lookup
entrypoint: find_pair_indices
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def find_pair_indices(nums, target):
      raise NotImplementedError
solution_code: |
  def find_pair_indices(nums, target):
      seen = {}
      for i, num in enumerate(nums):
          complement = target - num
          if complement in seen:
              return [seen[complement], i]
          seen[num] = i
      return []
fixtures:
  - id: two_sum_basic
    name: Basic pair lookup
    kwargs:
      nums: [2, 7, 11, 15]
      target: 9
    expected: [0, 1]
    comparator_id: exact_equal
  - id: two_sum_duplicates
    name: Duplicate values [3, 3]
    kwargs:
      nums: [3, 3]
      target: 6
    expected: [0, 1]
    comparator_id: exact_equal
  - id: two_sum_negatives
    name: Negative numbers
    kwargs:
      nums: [4, -1, 8, 6]
      target: 7
    expected: [1, 2]
    comparator_id: exact_equal
  - id: two_sum_missing
    name: No valid pair
    kwargs:
      nums: [1, 2, 3]
      target: 10
    expected: []
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: python.dicts_lookup
    title: Return a valid pair or an empty list
    criteria:
      - Return two distinct indices in order, including for repeated numbers, or an empty list if there is no solution.
  - id: dict_lookup_core
    skill_id: python.dicts_lookup
    required: true
    title: O(n) dict complement lookup with check-before-insert
    criteria:
      - Initialize `seen = {}`, check `complement in seen` before `seen[num] = i`, return `[seen[complement], i]` or `[]`.
hints:
  - tier: intuition
    content: As you scan left to right, remember every earlier value and its index so you can ask in O(1) if `target - num` already appeared.
  - tier: key_api
    content: "Use `seen = {}`, `for i, num in enumerate(nums):`, `if complement in seen:`, and `seen[num] = i`."
  - tier: pseudocode
    content: |
      1. `seen = {}`
      2. For `i, num` in `enumerate(nums)`:
         - `complement = target - num`
         - If `complement in seen`: return `[seen[complement], i]`
         - `seen[num] = i`
      3. Return `[]`.
---

# Lesson 04 · Dictionaries & Fast Lookup (10m)

## Syntax Quick Reference

```python
seen = {}                       # empty dict (hash map)
seen[key] = value               # insert or overwrite
if key in seen:                 # O(1) key lookup (NOT value lookup)
    val = seen[key]
safe = seen.get(key, -1)        # return -1 if key is missing
```

### Walk through a pair

For `[4, 1, 7]` and target `8`, after the first two positions you have `{4: 0, 1: 1}`. At `7` you need `1`, so return `[1, 2]`.

Predict what happens for `[3]` with target `6` if you store the current position **before** the lookup. Which index would be used twice?

## Task

Implement `find_pair_indices(nums, target)`. Return two different indices `[i, j]` with `i < j` and `nums[i] + nums[j] == target`. Choose the earliest possible `j`. If several pairs end there, choose the largest valid `i`. Return `[]` if there is no match. Aim for linear time.

**Example** `([2, 7, 11, 15], 9)` → `[0, 1]`. A single `3` cannot form a pair with itself.
