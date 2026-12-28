---
card_id: algo.remove_nth
slug: remove-nth-node-from-end-of-list
type: leetcode
title: "Remove Nth Node From End of List"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-19", "链表", "删除链表的倒数第 N 个结点", "remove-nth-node-from-end-of-list", "linked-list", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.remove_nth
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

  def remove_nth(head, n):
      raise NotImplementedError

  def run_case(head, n):
      return values(remove_nth(chain(head), n))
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

  def remove_nth(head, n):
      slow = fast = dummy = ListNode(0, head)
      for _ in range(n):
          fast = fast.next
      while fast.next:
          slow = slow.next
          fast = fast.next
      slow.next = slow.next.next
      return dummy.next

  def run_case(head, n):
      return values(remove_nth(chain(head), n))
fixtures:
  - id: lc_19_0
    name: "Input [3, 1, 4], 2"
    args: [[3, 1, 4], 2]
    expected: [3, 4]
    comparator_id: exact_equal
  - id: lc_19_1
    name: "Input [1], 1"
    args: [[1], 1]
    expected: []
    comparator_id: exact_equal
  - id: lc_19_2
    name: "Input [1, 2], 2"
    args: [[1, 2], 2]
    expected: [2]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Remove Nth Node From End of List · correctness"
    criteria:
      - "Remove the nth node counted from the end, with 1 meaning the last. Assume n is valid. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "A sentinel lets the trailing pointer stop just before the node to delete. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Remove Nth Node From End of List on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "A sentinel lets the trailing pointer stop just before the node to delete."
---

# 19. Remove Nth Node From End of List

Remove the nth node counted from the end, with 1 meaning the last. Assume n is valid. Return the resulting head. Lists are shown in traversal order.

Implement `remove_nth(head, n)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 4], 2` → `[3, 4]`
- `[1], 1` → `[]`
