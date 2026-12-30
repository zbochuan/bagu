---
card_id: pycourse.03_loops_enumerate
slug: pycourse-03-loops-enumerate
type: syntax_drill
title: "03 · Loops, range, enumerate & zip"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-03]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.loops_iteration
task_key: pycourse.03_loops_enumerate
entrypoint: matching_positions
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def matching_positions(left, right):
      """Return indices i where left[i] == right[i] across the overlapping prefix."""
      raise NotImplementedError
solution_code: |
  def matching_positions(left, right):
      indices = []
      for i, (a, b) in enumerate(zip(left, right)):
          if a == b:
              indices.append(i)
      return indices
fixtures:
  - id: equal_length
    name: Equal-length lists
    kwargs:
      left: [1, 2, 3, 4]
      right: [1, 9, 3, 0]
    expected: [0, 2]
    comparator_id: exact_equal
  - id: different_length
    name: Different lengths stop at shorter list
    kwargs:
      left: ["a", "b", "c", "d"]
      right: ["x", "b", "c"]
    expected: [1, 2]
    comparator_id: exact_equal
  - id: no_matches
    name: No matching elements
    kwargs:
      left: [1, 2]
      right: [3, 4]
    expected: []
    comparator_id: exact_equal
  - id: empty_side
    name: One empty list
    kwargs:
      left: []
      right: [1, 2]
    expected: []
    comparator_id: exact_equal
rubric:
  - id: loops_core
    skill_id: python.loops_iteration
    required: true
    title: Clean Pythonic iteration with enumerate/zip
    criteria:
      - Iterate over overlapping elements using `enumerate` and `zip` (or `range(min(len(left), len(right)))`) and collect matching indices.
hints:
  - tier: intuition
    content: Walk both lists at the same time and stop automatically at the shorter one, recording each index where the values match.
  - tier: key_api
    content: "Use `for i, (a, b) in enumerate(zip(left, right)):` or `for i in range(min(len(left), len(right))):`."
  - tier: pseudocode
    content: |
      1. Initialize `indices = []`.
      2. Loop `for i, (a, b) in enumerate(zip(left, right)):`.
      3. If `a == b`: `indices.append(i)`.
      4. Return `indices`.
---

# Lesson 03 · Loops, `range`, `enumerate` & `zip` (10m)

## Syntax Quick Reference

```python
for i in range(5):                   # 0, 1, 2, 3, 4
    ...
for i in range(4, -1, -1):           # 4, 3, 2, 1, 0
    ...
for i, val in enumerate(nums):       # index + element
    ...
for a, b in zip(left, right):        # stops at shorter sequence
    ...
for i, (a, b) in enumerate(zip(left, right)):
    ...
```

## Task

Implement `matching_positions(left, right)` returning a list of all indices `i` where `left[i] == right[i]` within the shorter list's length.
