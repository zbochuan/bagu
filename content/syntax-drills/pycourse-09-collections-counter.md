---
card_id: pycourse.09_collections_counter
slug: pycourse-09-collections-counter
type: syntax_drill
title: "09 · Counter & defaultdict"
domain: python_basics
difficulty: medium
tags: [python-course, python-syntax, lesson-09]
content_revision: 2
rubric_revision: 2
source: seed
skill_ids:
  - python.collections_mapping
  - python.sorting_lambda
task_key: pycourse.09_collections_counter
entrypoint: group_anagrams_sorted
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  def group_anagrams_sorted(words):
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
    title: Group words by letter counts
    criteria:
      - Each group contains only anagrams. Every duplicate is preserved. Explain how the key distinguishes words with different letter counts.
  - id: group_order
    skill_id: python.sorting_lambda
    title: Order groups and their members
    criteria:
      - Sort within each group, then compare groups by their first word. Verify that changing the order of the input leaves the result unchanged.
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

Implement `group_anagrams_sorted(words)`. Group words with exactly the same letters, counting repeats. Keep duplicate words. Sort each group alphabetically and order the groups by their first word.

**Example** `["tea", "bat", "eat", "tea"]` → `[["bat"], ["eat", "tea", "tea"]]`.
