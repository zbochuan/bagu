---
card_id: algo.trie_ops
slug: implement-trie-prefix-tree
type: leetcode
title: "Implement Trie (Prefix Tree)"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-208", "图论", "实现 Trie (前缀树)", "implement-trie-prefix-tree", "design", "trie", "hash-table", "string"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.graph]
task_key: algo.trie_ops
entrypoint: trie_ops
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def trie_ops(ops):
      raise NotImplementedError
solution_code: |
  def trie_ops(ops):
      root = {}
      out = []
      for op, word in ops:
          node = root
          if op == 'insert':
              for c in word:
                  node = node.setdefault(c, {})
              node['#'] = True
          else:
              for c in word:
                  if c not in node:
                      out.append(False)
                      break
                  node = node[c]
              else:
                  out.append(op == 'startsWith' or '#' in node)
      return out
fixtures:
  - id: lc_208_0
    name: "Input [[\"insert\", \"ant\"], [\"search\", \"an\"], [\"startsWith\", \"an\"]]"
    args: [[["insert", "ant"], ["search", "an"], ["startsWith", "an"]]]
    expected: [false, true]
    comparator_id: exact_equal
  - id: lc_208_1
    name: "Input [[\"search\", \"a\"]]"
    args: [[["search", "a"]]]
    expected: [false]
    comparator_id: exact_equal
  - id: lc_208_2
    name: "Input [[\"insert\", \"a\"], [\"search\", \"a\"]]"
    args: [[["insert", "a"], ["search", "a"]]]
    expected: [true]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.graph
    title: "Implement Trie (Prefix Tree) · correctness"
    criteria:
      - "Implement a prefix tree for lowercase words. Process [insert, word], [search, word] and [startsWith, prefix] operations. Return only the boolean query results."
  - id: reasoning
    skill_id: algo.graph
    title: Explain the invariant and cost
    criteria:
      - "Mark end-of-word separately from the existence of a path. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Implement Trie (Prefix Tree) on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Mark end-of-word separately from the existence of a path."
---

# 208. Implement Trie (Prefix Tree)

Implement a prefix tree for lowercase words. Process [insert, word], [search, word] and [startsWith, prefix] operations. Return only the boolean query results.

Implement `trie_ops(ops)`.

## Examples

- `[["insert", "ant"], ["search", "an"], ["startsWith", "an"]]` → `[false, true]`
- `[["search", "a"]]` → `[false]`
