---
card_id: algo.merge_lists
slug: merge-two-sorted-lists
type: leetcode
title: "Merge Two Sorted Lists"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-21", "链表", "合并两个有序链表", "merge-two-sorted-lists", "recursion", "linked-list"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.merge_lists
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

  def merge_lists(a, b):
      raise NotImplementedError

  def run_case(a, b):
      return values(merge_lists(chain(a), chain(b)))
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

  def merge_lists(a, b):
      tail = dummy = ListNode()
      while a and b:
          if a.val <= b.val:
              tail.next = a
              a = a.next
          else:
              tail.next = b
              b = b.next
          tail = tail.next
      tail.next = a or b
      return dummy.next

  def run_case(a, b):
      return values(merge_lists(chain(a), chain(b)))
fixtures:
  - id: lc_21_0
    name: "Input [1, 4], [1, 2]"
    args: [[1, 4], [1, 2]]
    expected: [1, 1, 2, 4]
    comparator_id: exact_equal
  - id: lc_21_1
    name: "Input [], [3]"
    args: [[], [3]]
    expected: [3]
    comparator_id: exact_equal
  - id: lc_21_2
    name: "Input [], []"
    args: [[], []]
    expected: []
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Merge Two Sorted Lists · correctness"
    criteria:
      - "Splice two ascending lists into one ascending list. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Grow a chain after a dummy head, taking the smaller front each time. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Merge Two Sorted Lists on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Grow a chain after a dummy head, taking the smaller front each time."
---

# 21. Merge Two Sorted Lists

Splice two ascending lists into one ascending list. Return the resulting head. Lists are shown in traversal order.

Implement `merge_lists(a, b)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 4], [1, 2]` → `[1, 1, 2, 4]`
- `[], [3]` → `[3]`
