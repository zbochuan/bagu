---
card_id: algo.reverse_groups
slug: reverse-nodes-in-k-group
type: leetcode
title: "Reverse Nodes in k-Group"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-25", "链表", "K 个一组翻转链表", "reverse-nodes-in-k-group", "recursion", "linked-list"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.linked_list]
task_key: algo.reverse_groups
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

  def reverse_groups(head, k):
      raise NotImplementedError

  def run_case(head, k):
      return values(reverse_groups(chain(head), k))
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

  def reverse_groups(head, k):
      before = dummy = ListNode(0, head)
      while True:
          end = before
          for _ in range(k):
              end = end.next
              if not end:
                  return dummy.next
          after = end.next
          first = cur = before.next
          prev = after
          while cur is not after:
              cur.next, prev, cur = (prev, cur, cur.next)
          before.next = end
          before = first

  def run_case(head, k):
      return values(reverse_groups(chain(head), k))
fixtures:
  - id: lc_25_0
    name: "Input [1, 2, 3, 4, 5], 3"
    args: [[1, 2, 3, 4, 5], 3]
    expected: [3, 2, 1, 4, 5]
    comparator_id: exact_equal
  - id: lc_25_1
    name: "Input [1, 2], 1"
    args: [[1, 2], 1]
    expected: [1, 2]
    comparator_id: exact_equal
  - id: lc_25_2
    name: "Input [1, 2, 3, 4], 2"
    args: [[1, 2, 3, 4], 2]
    expected: [2, 1, 4, 3]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.linked_list
    title: "Reverse Nodes in k-Group · correctness"
    criteria:
      - "Reverse links within each complete block of k nodes. Keep any shorter suffix intact. Assume k ≥ 1. Return the resulting head. Lists are shown in traversal order."
  - id: reasoning
    skill_id: algo.linked_list
    title: Explain the invariant and cost
    criteria:
      - "Locate the block end before rewiring and initialize the reverse pass with the successor. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Reverse Nodes in k-Group on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Locate the block end before rewiring and initialize the reverse pass with the successor."
---

# 25. Reverse Nodes in k-Group

Reverse links within each complete block of k nodes. Keep any shorter suffix intact. Assume k ≥ 1. Return the resulting head. Lists are shown in traversal order.

Implement `reverse_groups(head, k)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 2, 3, 4, 5], 3` → `[3, 2, 1, 4, 5]`
- `[1, 2], 1` → `[1, 2]`
