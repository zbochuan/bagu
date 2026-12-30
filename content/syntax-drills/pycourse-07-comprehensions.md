---
card_id: pycourse.07_comprehensions
slug: pycourse-07-comprehensions
type: syntax_drill
title: "07 · Comprehensions & Generator Expressions"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-07]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.comprehensions
task_key: pycourse.07_comprehensions
entrypoint: transform_scores
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def transform_scores(scores, threshold):
      """Keep scores >= threshold, square them, and summarize using comprehensions.

      Return a dict:
      - "squares": list of x * x for x in scores where x >= threshold
      - "square_map": dict mapping each kept str(x) -> x * x
      - "total": sum of the kept squares
      - "has_zero": True if any kept score equals 0
      """
      raise NotImplementedError
solution_code: |
  def transform_scores(scores, threshold):
      kept = [x for x in scores if x >= threshold]
      squares = [x * x for x in kept]
      return {
          "squares": squares,
          "square_map": {str(x): x * x for x in kept},
          "total": sum(squares),
          "has_zero": any(x == 0 for x in kept),
      }
fixtures:
  - id: comp_basic
    name: Positive and negative scores with threshold
    kwargs:
      scores: [-2, 0, 3, 5, 1]
      threshold: 0
    expected:
      squares: [0, 9, 25, 1]
      square_map:
        "0": 0
        "1": 1
        "3": 9
        "5": 25
      total: 35
      has_zero: true
    comparator_id: exact_equal
  - id: comp_none_kept
    name: No scores meet threshold
    kwargs:
      scores: [1, 2, 3]
      threshold: 10
    expected:
      squares: []
      square_map: {}
      total: 0
      has_zero: false
    comparator_id: exact_equal
  - id: comp_duplicates
    name: Duplicate kept values
    kwargs:
      scores: [2, 2, 4]
      threshold: 2
    expected:
      squares: [4, 4, 16]
      square_map:
        "2": 4
        "4": 16
      total: 24
      has_zero: false
    comparator_id: exact_equal
rubric:
  - id: comprehensions_core
    skill_id: python.comprehensions
    required: true
    title: List/dict comprehensions and generator expressions
    criteria:
      - Use list comprehension, dict comprehension, `sum(...)`, and `any(...)` cleanly.
hints:
  - tier: intuition
    content: Filter `kept` once with a list comprehension, then derive the squares list, dict, sum, and zero check from it.
  - tier: key_api
    content: "Use `[x for x in scores if x >= threshold]`, `{str(x): x * x for x in kept}`, `sum(...)`, and `any(x == 0 for x in kept)`."
  - tier: pseudocode
    content: |
      1. `kept = [x for x in scores if x >= threshold]`.
      2. `squares = [x * x for x in kept]`.
      3. Return dict with `squares`, `{str(x): x * x for x in kept}`, `sum(squares)`, and `any(x == 0 for x in kept)`.
---

# Lesson 07 · Comprehensions & Generator Expressions (10m)

## Syntax Quick Reference

```python
kept = [x for x in nums if x >= 0]         # list comprehension
sq_map = {x: x * x for x in kept}          # dict comprehension
unique = {x for x in kept}                 # set comprehension
total = sum(x * x for x in kept)           # generator (no extra list!)
has_zero = any(x == 0 for x in kept)       # short-circuits on first True
all_pos = all(x > 0 for x in kept)         # short-circuits on first False
```

## Task

Implement `transform_scores(scores, threshold)` returning `squares`, `square_map` (stringified key `str(x)` → `x * x` for JSON compatibility), `total`, and `has_zero` for all values `x >= threshold`.
