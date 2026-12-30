---
card_id: pycourse.08_sorting_lambda
slug: pycourse-08-sorting-lambda
type: syntax_drill
title: "08 · Sorting, key=lambda & Multi-Key Ties"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-08]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.sorting_lambda
task_key: pycourse.08_sorting_lambda
entrypoint: rank_tasks
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def rank_tasks(tasks):
      """Sort [name, priority, duration] lists without mutating input.

      Order by:
      1. priority DESCENDING
      2. duration ASCENDING
      3. name ASCENDING

      Return the list of task names in ranked order.
      """
      raise NotImplementedError
solution_code: |
  def rank_tasks(tasks):
      ordered = sorted(tasks, key=lambda t: (-t[1], t[2], t[0]))
      return [name for name, _, _ in ordered]
fixtures:
  - id: rank_basic
    name: Multi-key priority/duration/name tie-breaking
    kwargs:
      tasks:
        - ["deploy", 3, 20]
        - ["lint", 3, 10]
        - ["build", 3, 10]
        - ["docs", 1, 5]
        - ["hotfix", 5, 30]
    expected: ["hotfix", "build", "lint", "deploy", "docs"]
    comparator_id: exact_equal
  - id: rank_empty
    name: Empty list
    kwargs:
      tasks: []
    expected: []
    comparator_id: exact_equal
  - id: rank_negative_priority
    name: Negative priorities
    kwargs:
      tasks:
        - ["a", -1, 5]
        - ["b", -3, 1]
        - ["c", 0, 10]
    expected: ["c", "a", "b"]
    comparator_id: exact_equal
rubric:
  - id: sorting_lambda_core
    skill_id: python.sorting_lambda
    required: true
    title: Tuple key sorting with negated numeric priority
    criteria:
      - "Use `sorted(tasks, key=lambda t: (-t[1], t[2], t[0]))` without mutating input and return ranked task names."
hints:
  - tier: intuition
    content: Python compares tuples element-by-element. Negate a number inside the key tuple to sort just that field descending.
  - tier: key_api
    content: "Use `sorted(tasks, key=lambda t: (-t[1], t[2], t[0]))` and remember `list.sort()` returns `None`."
  - tier: pseudocode
    content: |
      1. `ordered = sorted(tasks, key=lambda t: (-t[1], t[2], t[0]))`.
      2. Return `[name for name, _, _ in ordered]`.
---

# Lesson 08 · Sorting, `key=lambda` & Multi-Key Ties (10m)

## Syntax Quick Reference

```python
# Returns a NEW list (original unchanged)
ordered = sorted(items, key=lambda x: (-x[1], x[2], x[0]))

# In-place sort — returns None! Never write `res = items.sort()`
items.sort(key=lambda x: x[0], reverse=True)
```

## Task

Implement `rank_tasks(tasks)` where each task is `[name, priority, duration]`. Sort by highest `priority`, then lowest `duration`, then alphabetically smallest `name`, and return just the task names.
