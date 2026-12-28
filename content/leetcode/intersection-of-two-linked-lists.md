---
card_id: algo.intersection
slug: intersection-of-two-linked-lists
type: leetcode
title: "Intersection of Two Linked Lists"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-160", "链表", "相交链表", "intersection-of-two-linked-lists", "hash-table", "linked-list", "two-pointers"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.intersection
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

  def intersection(a, b):
      raise NotImplementedError

  def run_case(a, b, tail):
      common = chain(tail)
      found = intersection(chain(a, common), chain(b, common))
      assert found is common
      return found.val if found else None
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

  def intersection(a, b):
      x, y = (a, b)
      while x is not y:
          x = x.next if x else b
          y = y.next if y else a
      return x

  def run_case(a, b, tail):
      common = chain(tail)
      found = intersection(chain(a, common), chain(b, common))
      assert found is common
      return found.val if found else None
fixtures:
  - id: lc_160_0
    name: "Input [1], [2, 3], [7, 8]"
    args: [[1], [2, 3], [7, 8]]
    expected: 7
    comparator_id: exact_equal
  - id: lc_160_1
    name: "Input [1], [1], []"
    args: [[1], [1], []]
    expected: null
    comparator_id: exact_equal
  - id: lc_160_2
    name: "Input [], [], [4]"
    args: [[], [], [4]]
    expected: 4
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Intersection of Two Linked Lists · correctness"
    criteria:
      - "Return the first shared node by identity, or None. Inputs are the two independent prefixes and their common tail. Tests report the shared value or null."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Switch heads at the end to equalize travel distances. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Intersection of Two Linked Lists on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Switch heads at the end to equalize travel distances."
---

# 160. Intersection of Two Linked Lists

Return the first shared node by identity, or None. Inputs are the two independent prefixes and their common tail. Tests report the shared value or null.

Implement `intersection(a, b)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1], [2, 3], [7, 8]` → `7`
- `[1], [1], []` → `null`
