---
card_id: algo.copy_random_list
slug: copy-list-with-random-pointer
type: leetcode
title: "Copy List with Random Pointer"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-138", "链表", "随机链表的复制", "copy-list-with-random-pointer", "hash-table", "linked-list"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.copy_random_list
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  class Node:

      def __init__(self, val, next=None, random=None):
          self.val, self.next, self.random = (val, next, random)

  def copy_random_list(head):
      raise NotImplementedError

  def run_case(pairs):
      nodes = [Node(x) for x, _ in pairs]
      for i, (_, j) in enumerate(pairs):
          if i + 1 < len(nodes):
              nodes[i].next = nodes[i + 1]
          if j is not None:
              nodes[i].random = nodes[j]
      node = copy_random_list(nodes[0] if nodes else None)
      new = []
      while node:
          assert node not in nodes and node not in new
          new.append(node)
          node = node.next
      return [[x.val, new.index(x.random) if x.random else None] for x in new]
solution_code: |
  class Node:

      def __init__(self, val, next=None, random=None):
          self.val, self.next, self.random = (val, next, random)

  def copy_random_list(head):
      copies = {None: None}
      node = head
      while node:
          copies[node] = Node(node.val)
          node = node.next
      node = head
      while node:
          copies[node].next = copies[node.next]
          copies[node].random = copies[node.random]
          node = node.next
      return copies[head]

  def run_case(pairs):
      nodes = [Node(x) for x, _ in pairs]
      for i, (_, j) in enumerate(pairs):
          if i + 1 < len(nodes):
              nodes[i].next = nodes[i + 1]
          if j is not None:
              nodes[i].random = nodes[j]
      node = copy_random_list(nodes[0] if nodes else None)
      new = []
      while node:
          assert node not in nodes and node not in new
          new.append(node)
          node = node.next
      return [[x.val, new.index(x.random) if x.random else None] for x in new]
fixtures:
  - id: lc_138_0
    name: "Input [[4, 1], [5, null]]"
    args: [[[4, 1], [5, null]]]
    expected: [[4, 1], [5, null]]
    comparator_id: exact_equal
  - id: lc_138_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_138_2
    name: "Input [[1, 0]]"
    args: [[[1, 0]]]
    expected: [[1, 0]]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Copy List with Random Pointer · correctness"
    criteria:
      - "Deep copy a list with next and random links. Each example node is [value, random target index or null]. Return the new head."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Allocate all copies before connecting the random edges. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Suppose two nodes point to each other through random links. How do you verify that following a copied link can never reach an original node?"
hints:
  - tier: intuition
    content: "Allocate all copies before connecting the random edges."
---

# 138. Copy List with Random Pointer

Deep copy a list with next and random links. Each example node is [value, random target index or null]. Return the new head.

Implement `copy_random_list(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[[4, 1], [5, null]]` → `[[4, 1], [5, null]]`
- `[]` → `[]`
