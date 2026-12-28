---
card_id: algo.merge_intervals
slug: merge-intervals
type: leetcode
title: Merge Overlapping Intervals
domain: algorithms
difficulty: medium
tags: [intervals, sorting, sweep-line, "hot-100", "lc-56", "普通数组", "合并区间", "merge-intervals", "array", "sorting", "quicksort"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - algo.intervals
  - algo.sorting
task_key: algo.merge_intervals
entrypoint: merge_intervals
time_budget_min: 12
cheatsheet_refs:
  - cheatsheets/python-collections-algo.md
starter_code: |
  def merge_intervals(intervals):
      """Merge all overlapping closed intervals [start, end]."""
      # TODO: Sort by start and sweep to merge overlapping ranges
      raise NotImplementedError
solution_code: |
  def merge_intervals(intervals):
      if not intervals:
          return []
      ordered = sorted(intervals, key=lambda iv: (iv[0], iv[1]))
      merged = [[ordered[0][0], ordered[0][1]]]
      for start, end in ordered[1:]:
          if start <= merged[-1][1]:
              if end > merged[-1][1]:
                  merged[-1][1] = end
          else:
              merged.append([start, end])
      return merged
fixtures:
  - id: intervals_basic
    name: Unsorted overlapping intervals
    kwargs:
      intervals: [[1, 3], [8, 10], [2, 6], [15, 18]]
    expected: [[1, 6], [8, 10], [15, 18]]
    comparator_id: exact_equal
  - id: intervals_touching
    name: Touching endpoints merge
    kwargs:
      intervals: [[1, 4], [4, 5]]
    expected: [[1, 5]]
    comparator_id: exact_equal
  - id: intervals_nested
    name: Fully contained interval does not shrink end
    kwargs:
      intervals: [[1, 10], [2, 5], [3, 7]]
    expected: [[1, 10]]
    comparator_id: exact_equal
  - id: intervals_empty
    name: Empty input
    kwargs:
      intervals: []
    expected: []
    comparator_id: exact_equal
rubric:
  - id: sort_and_sweep
    skill_id: algo.intervals
    required: true
    title: Sort by start and linear merge sweep
    criteria:
      - Sort intervals by start time and merge when next.start <= current.end using max(current.end, next.end).
  - id: edge_cases
    skill_id: algo.sorting
    required: true
    title: Empty, touching, and nested intervals
    criteria:
      - Handle empty list, touching endpoints, and nested intervals without mutating input incorrectly.
follow_up_prompts:
  - What is the time and space complexity, and can you avoid mutating the caller's list?
  - How would you adapt this if intervals arrive as a stream?
hints:
  - tier: intuition
    content: Once sorted by start time, any interval that overlaps with the last merged range must have start <= last_end.
  - tier: key_api
    content: "sorted(intervals, key=lambda iv: (iv[0], iv[1]))"
  - tier: pseudocode
    content: |
      for start, end in sorted(intervals):
          if not merged or start > merged[-1][1]: merged.append([start, end])
          else: merged[-1][1] = max(merged[-1][1], end)
---

# Merge Overlapping Intervals

Given a list of closed intervals `[[start, end], ...]`, merge all overlapping (or touching) intervals and return the sorted non-overlapping list.
