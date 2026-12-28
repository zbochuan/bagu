---
card_id: algo.detect_cycle
slug: linked-list-cycle-ii
type: leetcode
title: "Linked List Cycle II"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-142", "链表", "环形链表 II", "linked-list-cycle-ii", "hash-table", "linked-list", "two-pointers", "floyds-cycle-finding-algorithm"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.detect_cycle
entrypoint: run_case
time_budget_min: 22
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
      return nodes.index(result) if result else -1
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
              while head is not slow:
                  head = head.next
                  slow = slow.next
              return head
      return None

  def run_case(items, pos):
      nodes = [ListNode(x) for x in items]
      for a, b in zip(nodes, nodes[1:]):
          a.next = b
      if pos >= 0:
          nodes[-1].next = nodes[pos]
      result = cycle(nodes[0] if nodes else None)
      return nodes.index(result) if result else -1
fixtures:
  - id: lc_142_0
    name: "Input [2, 3, 4], 1"
    args: [[2, 3, 4], 1]
    expected: 1
    comparator_id: exact_equal
  - id: lc_142_1
    name: "Input [1, 1], -1"
    args: [[1, 1], -1]
    expected: -1
    comparator_id: exact_equal
  - id: lc_142_2
    name: "Input [4], 0"
    args: [[4], 0]
    expected: 0
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Linked List Cycle II · correctness"
    criteria:
      - "Return the cycle entry node or None. Tests report its index. The second test argument is the zero-based index linked from the tail, or −1 if acyclic."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Track a slow pointer and a fast pointer. Consider their distances at a meeting. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Linked List Cycle II on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Track a slow pointer and a fast pointer. Consider their distances at a meeting."
---

# 142. Linked List Cycle II

Return the cycle entry node or None. Tests report its index. The second test argument is the zero-based index linked from the tail, or −1 if acyclic.

Implement `cycle(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[2, 3, 4], 1` → `1`
- `[1, 1], -1` → `-1`
