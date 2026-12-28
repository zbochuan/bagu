---
card_id: algo.group_anagrams
slug: group-anagrams
type: leetcode
title: "Group Anagrams"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-49", "哈希", "字母异位词分组", "group-anagrams", "array", "hash-table", "string", "sorting"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.hash]
task_key: algo.group_anagrams
entrypoint: group_anagrams
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def group_anagrams(words):
      raise NotImplementedError
solution_code: |
  def group_anagrams(words):
      groups = {}
      for word in words:
          groups.setdefault(tuple(sorted(word)), []).append(word)
      return list(groups.values())
fixtures:
  - id: lc_49_0
    name: "Input [\"tea\", \"bat\", \"eat\", \"ate\"]"
    args: [["tea", "bat", "eat", "ate"]]
    expected: [["tea", "eat", "ate"], ["bat"]]
    comparator_id: unordered_equal
  - id: lc_49_1
    name: "Input [\"\", \"\"]"
    args: [["", ""]]
    expected: [["", ""]]
    comparator_id: unordered_equal
  - id: lc_49_2
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: unordered_equal
rubric:
  - id: correctness
    skill_id: algo.hash
    title: "Group Anagrams · correctness"
    criteria:
      - "Group words that have the same letters with identical counts. Keep repeated words. Group and word order do not matter."
  - id: reasoning
    skill_id: algo.hash
    title: Explain the invariant and cost
    criteria:
      - "What signature stays unchanged when a word is rearranged? Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Group Anagrams on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "What signature stays unchanged when a word is rearranged?"
---

# 49. Group Anagrams

Group words that have the same letters with identical counts. Keep repeated words. Group and word order do not matter.

Implement `group_anagrams(words)`.

## Examples

- `["tea", "bat", "eat", "ate"]` → `[["tea", "eat", "ate"], ["bat"]]`
- `["", ""]` → `[["", ""]]`
