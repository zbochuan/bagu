---
card_id: pycourse.05_sets_membership
slug: pycourse-05-sets-membership
type: syntax_drill
title: "05 · Sets, Uniqueness & Set Math"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-05]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.sets_ops
task_key: pycourse.05_sets_membership
entrypoint: analyze_tags
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def analyze_tags(a, b):
      """Compare two tag lists using Python sets.

      Return a dict with sorted unique lists:
      - "common": tags in both a and b
      - "only_a": tags only in a
      - "union": all unique tags across a and b
      """
      raise NotImplementedError
solution_code: |
  def analyze_tags(a, b):
      sa = set(a)
      sb = set(b)
      return {
          "common": sorted(sa & sb),
          "only_a": sorted(sa - sb),
          "union": sorted(sa | sb),
      }
fixtures:
  - id: tags_overlap
    name: Overlapping lists with duplicates
    kwargs:
      a: ["py", "ml", "py", "sql"]
      b: ["ml", "go", "ml"]
    expected:
      common: ["ml"]
      only_a: ["py", "sql"]
      union: ["go", "ml", "py", "sql"]
    comparator_id: exact_equal
  - id: tags_disjoint
    name: Disjoint lists
    kwargs:
      a: ["b", "a"]
      b: ["d", "c"]
    expected:
      common: []
      only_a: ["a", "b"]
      union: ["a", "b", "c", "d"]
    comparator_id: exact_equal
  - id: tags_empty
    name: Empty list b
    kwargs:
      a: ["x", "x"]
      b: []
    expected:
      common: []
      only_a: ["x"]
      union: ["x"]
    comparator_id: exact_equal
rubric:
  - id: sets_core
    skill_id: python.sets_ops
    required: true
    title: Set conversion, &, -, | operators, and sorted output
    criteria:
      - Convert lists to `set`, compute intersection (`&`), difference (`-`), and union (`|`), and return sorted lists in the result dict.
hints:
  - tier: intuition
    content: Convert both input lists to sets first so duplicates vanish and set math becomes one-character operators.
  - tier: key_api
    content: "Use `set(a)`, `sa & sb` (intersection), `sa - sb` (difference), `sa | sb` (union), and `sorted(...)`."
  - tier: pseudocode
    content: |
      1. `sa = set(a)` and `sb = set(b)`.
      2. Return `{"common": sorted(sa & sb), "only_a": sorted(sa - sb), "union": sorted(sa | sb)}`.
---

# Lesson 05 · Sets, Uniqueness & Set Math (10m)

## Syntax Quick Reference

```python
empty = set()        # NOT {} — {} creates an empty dict!
s = set([1, 2, 2])   # {1, 2}
s.add(3)
x in s               # O(1) membership test
a & b                # intersection
a - b                # in a, not in b
a | b                # union
sorted(a & b)        # returns a sorted list
```

## Task

Implement `analyze_tags(a, b)` returning `{"common": [...], "only_a": [...], "union": [...]}` where each value is a **sorted** list of unique tags.
