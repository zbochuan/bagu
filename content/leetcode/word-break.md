---
card_id: algo.word_break
slug: word-break
type: leetcode
title: "Word Break"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-139", "动态规划", "单词拆分", "word-break", "trie", "memoization", "array", "hash-table", "string", "dynamic-programming", "brute-force-search"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.dp]
task_key: algo.word_break
entrypoint: word_break
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def word_break(s, words):
      raise NotImplementedError
solution_code: |
  def word_break(s, words):
      ok = [True] + [False] * len(s)
      for i in range(1, len(s) + 1):
          ok[i] = any((len(w) <= i and ok[i - len(w)] and s.startswith(w, i - len(w)) for w in words))
      return ok[-1]
fixtures:
  - id: lc_139_0
    name: "Input \"applepie\", [\"apple\", \"pie\"]"
    args: ["applepie", ["apple", "pie"]]
    expected: true
    comparator_id: exact_equal
  - id: lc_139_1
    name: "Input \"cars\", [\"car\", \"ca\", \"rs\"]"
    args: ["cars", ["car", "ca", "rs"]]
    expected: true
    comparator_id: exact_equal
  - id: lc_139_2
    name: "Input \"catz\", [\"cat\"]"
    args: ["catz", ["cat"]]
    expected: false
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.dp
    title: "Word Break · correctness"
    criteria:
      - "Can s be split entirely into dictionary words? You can reuse words."
  - id: reasoning
    skill_id: algo.dp
    title: Explain the invariant and cost
    criteria:
      - "Track which prefix lengths are reachable. Extend them by matching dictionary words. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Word Break on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Track which prefix lengths are reachable. Extend them by matching dictionary words."
---

# 139. Word Break

Can s be split entirely into dictionary words? You can reuse words.

Implement `word_break(s, words)`.

## Examples

- `"applepie", ["apple", "pie"]` → `true`
- `"cars", ["car", "ca", "rs"]` → `true`
