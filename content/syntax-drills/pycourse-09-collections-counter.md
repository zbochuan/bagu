---
card_id: pycourse.09_collections_counter
slug: pycourse-09-collections-counter
type: syntax_drill
title: "09 · Counter & defaultdict"
domain: python_basics
difficulty: medium
tags: [python-course, python-syntax, lesson-09]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - python.collections_mapping
task_key: pycourse.09_collections_counter
entrypoint: group_anagrams_sorted
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  from collections import defaultdict

  def group_anagrams_sorted(words):
      """Group anagrams together in deterministic sorted order.

      - Sort words inside each group alphabetically.
      - Sort groups by their first word alphabetically.
      """
      raise NotImplementedError
solution_code: |
  from collections import defaultdict

  def group_anagrams_sorted(words):
      groups = defaultdict(list)
      for word in words:
          key = "".join(sorted(word))
          groups[key].append(word)
      result = [sorted(bucket) for bucket in groups.values()]
      result.sort(key=lambda g: g[0])
      return result
fixtures:
  - id: anagrams_basic
    name: Classic anagram groups
    kwargs:
      words: ["eat", "tea", "tan", "ate", "nat", "bat"]
    expected:
      - ["ate", "eat", "tea"]
      - ["bat"]
      - ["nat", "tan"]
    comparator_id: exact_equal
  - id: anagrams_empty
    name: Empty input
    kwargs:
      words: []
    expected: []
    comparator_id: exact_equal
  - id: anagrams_dupes
    name: Duplicate words preserved
    kwargs:
      words: ["ab", "ba", "ab"]
    expected:
      - ["ab", "ab", "ba"]
    comparator_id: exact_equal
rubric:
  - id: collections_core
    skill_id: python.collections_mapping
    required: true
    title: defaultdict(list) grouping with canonical sorted key
    criteria:
      - Use `defaultdict(list)` keyed by `"".join(sorted(word))` and return deterministically sorted groups.
hints:
  - tier: intuition
    content: Two strings are anagrams if and only if sorting their characters produces the same canonical string key.
  - tier: key_api
    content: "Use `groups = defaultdict(list)`, `key = \"\".join(sorted(word))`, and `groups[key].append(word)`."
  - tier: pseudocode
    content: |
      1. `groups = defaultdict(list)`
      2. For `word` in `words`: `groups["".join(sorted(word))].append(word)`.
      3. Build `result = [sorted(bucket) for bucket in groups.values()]`.
      4. Sort `result` by `g[0]` and return it.
---

# Lesson 09 · `Counter` & `defaultdict` (10m)

## Syntax Quick Reference

```python
from collections import Counter, defaultdict

freq = Counter("ababa")         # Counter({'a': 3, 'b': 2})
freq["missing"]                 # 0 (no KeyError!)
freq.most_common(1)             # [('a', 3)]

groups = defaultdict(list)      # missing key auto-creates []
groups[key].append(item)        # no `if key not in groups:` boilerplate!

canon = "".join(sorted("tea"))  # "aet"
```

## Task

Implement `group_anagrams_sorted(words)` using `defaultdict(list)`. Sort each group alphabetically and sort the outer list by each group's first word.
