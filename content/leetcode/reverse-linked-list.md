---
card_id: algo.reverse_list
slug: reverse-linked-list
type: leetcode
title: "Reverse Linked List"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-206", "链表", "反转链表", "reverse-linked-list", "recursion", "linked-list"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.reverse_list
entrypoint: run_case
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  class ListNode:

      def __init__(self, val=0, next=None):
          self.val = val
          self.next = next

  def chain(values, tail=None):
      for x in reversed(values):
          tail = ListNode(x, tail)
      return tail

  def values(head):
      out = []
      while head:
          out.append(head.val)
          head = head.next
      return out

  def reverse_list(head):
      raise NotImplementedError

  def run_case(head):
      return values(reverse_list(chain(head)))
solution_code: |
  class ListNode:

      def __init__(self, val=0, next=None):
          self.val = val
          self.next = next

  def chain(values, tail=None):
      for x in reversed(values):
          tail = ListNode(x, tail)
      return tail

  def values(head):
      out = []
      while head:
          out.append(head.val)
          head = head.next
      return out

  def reverse_list(head):
      prev = None
      while head:
          head.next, prev, head = (prev, head, head.next)
      return prev

  def run_case(head):
      return values(reverse_list(chain(head)))
fixtures:
  - id: lc_206_0
    name: "Input [2, 4, 1]"
    args: [[2, 4, 1]]
    expected: [1, 4, 2]
    comparator_id: exact_equal
  - id: lc_206_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_206_2
    name: "Input [5]"
    args: [[5]]
    expected: [5]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Reverse Linked List · correctness"
    criteria:
      - "Reverse a singly linked list using the existing nodes. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Save the next link before redirecting the current link. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For 2 → 4 → 1, what do you need to remember when reversing the link out of 4 so that 1 stays reachable?"
hints:
  - tier: intuition
    content: "Save the next link before redirecting the current link."
---

# 206. Reverse Linked List

Reverse a singly linked list using the existing nodes. Return the resulting head. Lists are shown in traversal order.

Implement `reverse_list(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[2, 4, 1]` → `[1, 4, 2]`
- `[]` → `[]`
