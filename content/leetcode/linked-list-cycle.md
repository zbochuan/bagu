---
card_id: algo.has_cycle
slug: linked-list-cycle
type: leetcode
title: "Linked List Cycle"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-141", "链表", "环形链表", "linked-list-cycle", "hash-table", "linked-list", "two-pointers", "floyds-cycle-finding-algorithm"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.has_cycle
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

  def cycle(head):
      raise NotImplementedError

  def run_case(items, pos):
      nodes = [ListNode(x) for x in items]
      for a, b in zip(nodes, nodes[1:]):
          a.next = b
      if pos >= 0:
          nodes[-1].next = nodes[pos]
      result = cycle(nodes[0] if nodes else None)
      return result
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

  def cycle(head):
      slow = fast = head
      while fast and fast.next:
          slow = slow.next
          fast = fast.next.next
          if slow is fast:
              return True
      return False

  def run_case(items, pos):
      nodes = [ListNode(x) for x in items]
      for a, b in zip(nodes, nodes[1:]):
          a.next = b
      if pos >= 0:
          nodes[-1].next = nodes[pos]
      result = cycle(nodes[0] if nodes else None)
      return result
fixtures:
  - id: lc_141_0
    name: "Input [2, 3, 4], 1"
    args: [[2, 3, 4], 1]
    expected: true
    comparator_id: exact_equal
  - id: lc_141_1
    name: "Input [1, 1], -1"
    args: [[1, 1], -1]
    expected: false
    comparator_id: exact_equal
  - id: lc_141_2
    name: "Input [4], 0"
    args: [[4], 0]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Linked List Cycle · correctness"
    criteria:
      - "Return whether a cycle exists. The second test argument is the zero-based index linked from the tail, or −1 if acyclic."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Track a slow pointer and a fast pointer. Consider their distances at a meeting. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Linked List Cycle on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Track a slow pointer and a fast pointer. Consider their distances at a meeting."
---

# 141. Linked List Cycle

Return whether a cycle exists. The second test argument is the zero-based index linked from the tail, or −1 if acyclic.

Implement `cycle(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[2, 3, 4], 1` → `true`
- `[1, 1], -1` → `false`
