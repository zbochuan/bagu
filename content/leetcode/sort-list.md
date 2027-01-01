---
card_id: algo.sort_list
slug: sort-list
type: leetcode
title: "Sort List"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-148", "链表", "排序链表", "sort-list", "linked-list", "two-pointers", "divide-and-conquer", "sorting", "merge-sort"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.sort_list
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

  def sort_list(head):
      raise NotImplementedError

  def run_case(head):
      return values(sort_list(chain(head)))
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

  def sort_list(head):
      if not head or not head.next:
          return head
      slow, fast = (head, head.next)
      while fast and fast.next:
          slow = slow.next
          fast = fast.next.next
      other = slow.next
      slow.next = None
      a, b = (sort_list(head), sort_list(other))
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

  def run_case(head):
      return values(sort_list(chain(head)))
fixtures:
  - id: lc_148_0
    name: "Input [3, 1, -1, 2]"
    args: [[3, 1, -1, 2]]
    expected: [-1, 1, 2, 3]
    comparator_id: exact_equal
  - id: lc_148_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_148_2
    name: "Input [2, 2]"
    args: [[2, 2]]
    expected: [2, 2]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Sort List · correctness"
    criteria:
      - "Sort the nodes in ascending order in O(n log n) time. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Split at the midpoint and merge two recursively sorted halves. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For 3 → 1 → -1 → 2, explain how your approach preserves all four nodes and bounds the total work as the list grows."
hints:
  - tier: intuition
    content: "Split at the midpoint and merge two recursively sorted halves."
---

# 148. Sort List

Sort the nodes in ascending order in O(n log n) time. Return the resulting head. Lists are shown in traversal order.

Implement `sort_list(head)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, -1, 2]` → `[-1, 1, 2, 3]`
- `[]` → `[]`
