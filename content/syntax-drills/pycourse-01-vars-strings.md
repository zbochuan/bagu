---
card_id: pycourse.01_vars_strings
slug: pycourse-01-vars-strings
type: syntax_drill
title: "01 · Variables, Types & Strings"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-01]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.vars_strings
task_key: pycourse.01_vars_strings
entrypoint: format_normalized_ratio
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def format_normalized_ratio(label, total, parts):
      """Clean label and format integer quotient and remainder.

      Rules:
      - If total is None or parts is None or parts == 0, return "invalid".
      - Strip whitespace, lowercase label, and collapse internal spaces with "-".
      - Return f"{slug}:{q}r{r}" where q = total // parts and r = total % parts.
      """
      raise NotImplementedError
solution_code: |
  def format_normalized_ratio(label, total, parts):
      if total is None or parts is None or parts == 0:
          return "invalid"
      slug = "-".join(label.strip().lower().split())
      q = total // parts
      r = total % parts
      return f"{slug}:{q}r{r}"
fixtures:
  - id: basic_ratio
    name: Basic string cleanup and floor division
    kwargs:
      label: "  Batch   Size "
      total: 17
      parts: 5
    expected: "batch-size:3r2"
    comparator_id: exact_equal
  - id: exact_division
    name: Zero remainder
    kwargs:
      label: "Tokens"
      total: 12
      parts: 4
    expected: "tokens:3r0"
    comparator_id: exact_equal
  - id: zero_parts
    name: Division by zero guard
    kwargs:
      label: "Error"
      total: 10
      parts: 0
    expected: "invalid"
    comparator_id: exact_equal
  - id: none_input
    name: None guard
    kwargs:
      label: "Missing"
      total: null
      parts: 3
    expected: "invalid"
    comparator_id: exact_equal
rubric:
  - id: vars_strings_core
    skill_id: python.vars_strings
    required: true
    title: None guard, string cleanup, // and %, f-string
    criteria:
      - Guard None and zero divisor using `is None`, clean label with strip/lower/split/join, compute `//` and `%`, and return an f-string.
hints:
  - tier: intuition
    content: Check invalid inputs first, then normalize the string by splitting on whitespace and joining with `-`.
  - tier: key_api
    content: "Use `is None`, `//` (floor division), `%` (remainder), `label.strip().lower().split()`, `\"-\".join(...)`, and `f\"{slug}:{q}r{r}\"`."
  - tier: pseudocode
    content: |
      1. If `total is None or parts is None or parts == 0`: return `"invalid"`.
      2. Build `slug = "-".join(label.strip().lower().split())`.
      3. Compute `q = total // parts` and `r = total % parts`.
      4. Return `f"{slug}:{q}r{r}"`.
---

# Lesson 01 · Variables, Types & Strings (10m)

## Syntax Quick Reference

```python
if x is None or y == 0:         # Python uses `is None`, not `== null`
    return "invalid"

q = 17 // 5                     # 3 (integer division; `/` always returns float!)
r = 17 % 5                      # 2 (remainder)
words = "  Hi   All ".strip().lower().split()  # ["hi", "all"]
slug = "-".join(words)          # "hi-all"
msg = f"{slug}:{q}r{r}"         # "hi-all:3r2"
```

## Task

Implement `format_normalized_ratio(label, total, parts)`:
1. If `total` is `None`, `parts` is `None`, or `parts == 0`, return `"invalid"`.
2. Strip surrounding whitespace from `label`, lowercase it, collapse whitespace runs to single `-`.
3. Return `f"{slug}:{q}r{r}"` using integer quotient `//` and remainder `%`.
