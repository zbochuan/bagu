---
card_id: algo.is_palindrome_list
slug: palindrome-linked-list
type: leetcode
title: "Palindrome Linked List"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-234", "链表", "回文链表", "palindrome-linked-list", "stack", "recursion", "linked-list", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.is_palindrome_list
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

  def is_palindrome_list(head):
      raise NotImplementedError

  def run_case(items):
      return is_palindrome_list(chain(items))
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

  def is_palindrome_list(head):
      slow = fast = head
      while fast and fast.next:
          slow = slow.next
          fast = fast.next.next
      prev = None
      while slow:
          slow.next, prev, slow = (prev, slow, slow.next)
      while prev:
          if head.val != prev.val:
              return False
          head, prev = (head.next, prev.next)
      return True

  def run_case(items):
      return is_palindrome_list(chain(items))
fixtures:
  - id: lc_234_0
    name: "Input [1, 4, 1]"
    args: [[1, 4, 1]]
    expected: true
    comparator_id: exact_equal
  - id: lc_234_1
    name: "Input [1, 2]"
    args: [[1, 2]]
    expected: false
    comparator_id: exact_equal
  - id: lc_234_2
    name: "Input [1, 2, 2, 1]"
    args: [[1, 2, 2, 1]]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Palindrome Linked List · correctness"
    criteria:
      - "Return whether the node values read identically in both directions. Input is in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Find the midpoint with two speeds, then compare against a reversed second half. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Palindrome Linked List on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Find the midpoint with two speeds, then compare against a reversed second half."
---

# 234. Palindrome Linked List

Return whether the node values read identically in both directions. Input is in traversal order.

Implement `is_palindrome_list(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 4, 1]` → `true`
- `[1, 2]` → `false`
