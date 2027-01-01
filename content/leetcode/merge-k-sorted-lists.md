---
card_id: algo.merge_k_lists
slug: merge-k-sorted-lists
type: leetcode
title: "Merge k Sorted Lists"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-23", "链表", "合并 K 个升序链表", "merge-k-sorted-lists", "linked-list", "divide-and-conquer", "heap-priority-queue", "merge-sort", "tournament-sort"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.merge_k_lists
entrypoint: run_case
time_budget_min: 35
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

  def merge_k_lists(lists):
      raise NotImplementedError

  def run_case(lists):
      return values(merge_k_lists([chain(xs) for xs in lists]))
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

  def merge_k_lists(lists):
      import heapq
      heap = [(node.val, i, node) for i, node in enumerate(lists) if node]
      heapq.heapify(heap)
      tail = dummy = ListNode()
      while heap:
          _, i, node = heapq.heappop(heap)
          tail.next = node
          tail = node
          if node.next:
              heapq.heappush(heap, (node.next.val, i, node.next))
      return dummy.next

  def run_case(lists):
      return values(merge_k_lists([chain(xs) for xs in lists]))
fixtures:
  - id: lc_23_0
    name: "Input [[1, 3], [1, 2], []]"
    args: [[[1, 3], [1, 2], []]]
    expected: [1, 1, 2, 3]
    comparator_id: exact_equal
  - id: lc_23_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_23_2
    name: "Input [[], [0]]"
    args: [[[], [0]]]
    expected: [0]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Merge k Sorted Lists · correctness"
    criteria:
      - "Merge a list of sorted linked lists. Return the head of the ascending result. Examples show values in order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Keep one candidate per nonempty list in a heap, breaking ties with its list index. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "When merging [[1, 3], [1, 2], []], how does your code keep both copies of 1 and choose the next node after a list runs out?"
hints:
  - tier: intuition
    content: "Keep one candidate per nonempty list in a heap, breaking ties with its list index."
---

# 23. Merge k Sorted Lists

Merge a list of sorted linked lists. Return the head of the ascending result. Examples show values in order.

Implement `merge_k_lists(lists)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[[1, 3], [1, 2], []]` → `[1, 1, 2, 3]`
- `[]` → `[]`
