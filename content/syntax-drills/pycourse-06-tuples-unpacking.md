---
card_id: pycourse.06_tuples_unpacking
slug: pycourse-06-tuples-unpacking
type: syntax_drill
title: "06 · Tuples, Unpacking & Functions"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-06]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.tuples_functions
task_key: pycourse.06_tuples_unpacking
entrypoint: summarize_records
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def summarize_records(records, min_score=0, seen=None):
      """Filter (name, score) pairs with score >= min_score and not in seen.

      Return [best_name, best_score, count] where best is the highest score
      (tie-break by lexicographically smallest name).
      If no record matches, return ["", 0, 0].
      Use None default safely instead of mutable defaults.
      """
      raise NotImplementedError
solution_code: |
  def summarize_records(records, min_score=0, seen=None):
      blocked = set() if seen is None else set(seen)
      best_name = ""
      best_score = 0
      count = 0
      for name, score in records:
          if score < min_score or name in blocked:
              continue
          count += 1
          if count == 1 or score > best_score or (score == best_score and name < best_name):
              best_name, best_score = name, score
      return [best_name, best_score, count]
fixtures:
  - id: records_basic
    name: Filtering and tie-breaking
    kwargs:
      records: [["alice", 90], ["bob", 95], ["carol", 95], ["dan", 60]]
      min_score: 80
    expected: ["bob", 95, 3]
    comparator_id: exact_equal
  - id: records_blocked
    name: Ignore seen names
    kwargs:
      records: [["alice", 90], ["bob", 95], ["carol", 95]]
      min_score: 80
      seen: ["bob"]
    expected: ["carol", 95, 2]
    comparator_id: exact_equal
  - id: records_none_match
    name: Empty result when none qualify
    kwargs:
      records: [["alice", 50]]
      min_score: 80
    expected: ["", 0, 0]
    comparator_id: exact_equal
  - id: records_negative
    name: Negative scores allowed when min_score is negative
    kwargs:
      records: [["z", -5], ["a", -5], ["b", -10]]
      min_score: -10
    expected: ["a", -5, 3]
    comparator_id: exact_equal
rubric:
  - id: tuples_unpacking_core
    skill_id: python.tuples_functions
    required: true
    title: Safe None default and tuple unpacking
    criteria:
      - Unpack `(name, score)` directly in the loop, handle `seen=None` safely, and tie-break highest score then smallest name.
hints:
  - tier: intuition
    content: Unpack each pair directly into `name, score` inside the loop and track the first qualifying entry separately so negative scores work cleanly.
  - tier: key_api
    content: "Use `blocked = set() if seen is None else set(seen)`, `for name, score in records:`, and tuple assignment `best_name, best_score = name, score`."
  - tier: pseudocode
    content: |
      1. Convert `seen` safely to `blocked = set() if seen is None else set(seen)`.
      2. Loop `for name, score in records:`, skip if `score < min_score or name in blocked`.
      3. Increment `count`; update `best_name, best_score` on first match, higher score, or tie with smaller name.
      4. Return `[best_name, best_score, count]`.
---

# Lesson 06 · Tuples, Unpacking & Functions (10m)

## Syntax Quick Reference

```python
for name, score in records:       # unpack 2-element pair directly
    ...
a, b = b, a                       # swap without temp variable

def f(items, seen=None):          # SAFE default! Never use seen=set() or seen=[]
    blocked = set() if seen is None else set(seen)
```

## Task

Implement `summarize_records(records, min_score=0, seen=None)` returning `[best_name, best_score, count]` for eligible records (or `["", 0, 0]` if none match). Ties break by smallest `name`.
