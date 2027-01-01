---
card_id: algo.swap_pairs
slug: swap-nodes-in-pairs
type: leetcode
title: "Swap Nodes in Pairs"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-24", "链表", "两两交换链表中的节点", "swap-nodes-in-pairs", "recursion", "linked-list"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.swap_pairs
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

  def swap_pairs(head):
      raise NotImplementedError

  def run_case(head):
      return values(swap_pairs(chain(head)))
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

  def swap_pairs(head):
      prev = dummy = ListNode(0, head)
      while prev.next and prev.next.next:
          a = prev.next
          b = a.next
          prev.next, b.next, a.next = (b, a, b.next)
          prev = a
      return dummy.next

  def run_case(head):
      return values(swap_pairs(chain(head)))
fixtures:
  - id: lc_24_0
    name: "Input [1, 2, 3]"
    args: [[1, 2, 3]]
    expected: [2, 1, 3]
    comparator_id: exact_equal
  - id: lc_24_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_24_2
    name: "Input [1, 2, 3, 4]"
    args: [[1, 2, 3, 4]]
    expected: [2, 1, 4, 3]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Swap Nodes in Pairs · correctness"
    criteria:
      - "Relink each adjacent pair in reverse order. Leave an odd final node alone. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Track the node immediately before each pair. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For 1 → 2 → 3, how do you reconnect the swapped pair to 3? Why does the final node stay in place?"
hints:
  - tier: intuition
    content: "Track the node immediately before each pair."
---

# 24. Swap Nodes in Pairs

Relink each adjacent pair in reverse order. Leave an odd final node alone. Return the resulting head. Lists are shown in traversal order.

Implement `swap_pairs(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 2, 3]` → `[2, 1, 3]`
- `[]` → `[]`
