---
card_id: algo.add_numbers
slug: add-two-numbers
type: leetcode
title: "Add Two Numbers"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-2", "链表", "两数相加", "add-two-numbers", "recursion", "linked-list", "math"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.add_numbers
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

  def add_numbers(a, b):
      raise NotImplementedError

  def run_case(a, b):
      return values(add_numbers(chain(a), chain(b)))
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

  def add_numbers(a, b):
      tail = dummy = ListNode()
      carry = 0
      while a or b or carry:
          total = carry
          if a:
              total += a.val
              a = a.next
          if b:
              total += b.val
              b = b.next
          carry, digit = divmod(total, 10)
          tail.next = ListNode(digit)
          tail = tail.next
      return dummy.next

  def run_case(a, b):
      return values(add_numbers(chain(a), chain(b)))
fixtures:
  - id: lc_2_0
    name: "Input [1, 2], [9, 3]"
    args: [[1, 2], [9, 3]]
    expected: [0, 6]
    comparator_id: exact_equal
  - id: lc_2_1
    name: "Input [9, 9], [1]"
    args: [[9, 9], [1]]
    expected: [0, 0, 1]
    comparator_id: exact_equal
  - id: lc_2_2
    name: "Input [0], [0]"
    args: [[0], [0]]
    expected: [0]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Add Two Numbers · correctness"
    criteria:
      - "Sum two nonnegative integers represented as lists of digits, least significant first. Keep that order. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Carry may create a final digit after both lists end. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Add Two Numbers on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Carry may create a final digit after both lists end."
---

# 2. Add Two Numbers

Sum two nonnegative integers represented as lists of digits, least significant first. Keep that order. Return the resulting head. Lists are shown in traversal order.

Implement `add_numbers(a, b)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 2], [9, 3]` → `[0, 6]`
- `[9, 9], [1]` → `[0, 0, 1]`
