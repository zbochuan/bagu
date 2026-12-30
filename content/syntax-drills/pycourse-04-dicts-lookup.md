---
card_id: pycourse.04_dicts_lookup
slug: pycourse-04-dicts-lookup
type: syntax_drill
title: "04 · Dictionaries & Fast Lookup (Two Sum)"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-04]
content_revision: 1
rubric_revision: 1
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
      """Return [i, j] (i < j) such that nums[i] + nums[j] == target, or [].

      Use a dict to store previously seen value -> index.
      Check membership BEFORE inserting the current number.
      """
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

> Critical pattern: **check `complement in seen` BEFORE `seen[num] = i`**, otherwise `[3, 3]` with `target = 6` could match index `0` with itself.

## Task

Implement `find_pair_indices(nums, target)` returning `[earlier_idx, current_idx]` for the first valid pair summing to `target`, or `[]` if none exists.
