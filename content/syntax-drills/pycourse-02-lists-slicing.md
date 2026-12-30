---
card_id: pycourse.02_lists_slicing
slug: pycourse-02-lists-slicing
type: syntax_drill
title: "02 · Lists, Indexing & Slicing"
domain: python_basics
difficulty: easy
tags: [python-course, python-syntax, lesson-02]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.lists_slicing
task_key: pycourse.02_lists_slicing
entrypoint: rotate_and_trim
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def rotate_and_trim(nums, k, reverse=False):
      """Rotate nums right by k steps without mutating input.

      If reverse is True, reverse the rotated list.
      Handle empty lists and k >= len(nums).
      """
      raise NotImplementedError
solution_code: |
  def rotate_and_trim(nums, k, reverse=False):
      if not nums:
          return []
      shift = k % len(nums)
      rotated = nums[-shift:] + nums[:-shift] if shift else nums[:]
      return rotated[::-1] if reverse else rotated
fixtures:
  - id: rotate_basic
    name: Basic right rotation
    kwargs:
      nums: [1, 2, 3, 4, 5]
      k: 2
      reverse: false
    expected: [4, 5, 1, 2, 3]
    comparator_id: exact_equal
  - id: rotate_wrap_reverse
    name: k larger than length with reverse
    kwargs:
      nums: [10, 20, 30, 40]
      k: 5
      reverse: true
    expected: [30, 20, 10, 40]
    comparator_id: exact_equal
  - id: rotate_zero
    name: Zero shift returns copy
    kwargs:
      nums: [7, 8, 9]
      k: 0
      reverse: false
    expected: [7, 8, 9]
    comparator_id: exact_equal
  - id: rotate_empty
    name: Empty list
    kwargs:
      nums: []
      k: 3
      reverse: true
    expected: []
    comparator_id: exact_equal
rubric:
  - id: slicing_core
    skill_id: python.lists_slicing
    required: true
    title: Modulo shift, slicing, and reverse step
    criteria:
      - Handle empty list and `k % len(nums)`, rotate with slice concatenation without mutating input, and reverse with `[::-1]`.
hints:
  - tier: intuition
    content: Rotating right by `k` moves the last `k % len(nums)` elements to the front.
  - tier: key_api
    content: "Use `shift = k % len(nums)`, `nums[-shift:] + nums[:-shift]` (guard `shift == 0`!), and `rotated[::-1]`."
  - tier: pseudocode
    content: |
      1. If `not nums`: return `[]`.
      2. Compute `shift = k % len(nums)`.
      3. If `shift == 0`: `rotated = nums[:]`, else `rotated = nums[-shift:] + nums[:-shift]`.
      4. Return `rotated[::-1]` if `reverse` else `rotated`.
---

# Lesson 02 · Lists, Indexing & Slicing (10m)

## Syntax Quick Reference

```python
a = [10, 20, 30, 40, 50]
a[-1]          # 50 (last element)
a[-2:]         # [40, 50] (last 2)
a[:-2]         # [10, 20, 30] (everything before last 2)
a[1:4]         # [20, 30, 40] (start inclusive, stop exclusive)
a[::-1]        # [50, 40, 30, 20, 10] (reversed copy)
a[:]           # shallow copy
```

> Watch out: when `shift == 0`, `nums[-0:]` is `nums[0:]` (the whole list), NOT empty!

## Task

Implement `rotate_and_trim(nums, k, reverse=False)` to rotate `nums` **right** by `k` steps and optionally reverse it, without mutating `nums`.
