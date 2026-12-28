---
card_id: algo.kth_smallest
slug: kth-smallest-element-in-a-bst
type: leetcode
title: "Kth Smallest Element in a BST"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-230", "二叉树", "二叉搜索树中第 K 小的元素", "kth-smallest-element-in-a-bst", "tree", "depth-first-search", "binary-search-tree", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.kth_smallest
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  class TreeNode:

      def __init__(self, val=0, left=None, right=None):
          self.val, self.left, self.right = (val, left, right)

  def build(items):
      if not items:
          return None
      root = TreeNode(items[0])
      queue = [root]
      rest = iter(items[1:])
      for node in queue:
          for side in ['left', 'right']:
              x = next(rest, None)
              if x is not None:
                  child = TreeNode(x)
                  setattr(node, side, child)
                  queue.append(child)
      return root

  def kth_smallest(root, k):
      raise NotImplementedError

  def run_case(items, k):
      root = build(items)
      return kth_smallest(root, k)
solution_code: |
  class TreeNode:

      def __init__(self, val=0, left=None, right=None):
          self.val, self.left, self.right = (val, left, right)

  def build(items):
      if not items:
          return None
      root = TreeNode(items[0])
      queue = [root]
      rest = iter(items[1:])
      for node in queue:
          for side in ['left', 'right']:
              x = next(rest, None)
              if x is not None:
                  child = TreeNode(x)
                  setattr(node, side, child)
                  queue.append(child)
      return root

  def kth_smallest(root, k):
      stack = []
      while root or stack:
          while root:
              stack.append(root)
              root = root.left
          root = stack.pop()
          k -= 1
          if not k:
              return root.val
          root = root.right

  def run_case(items, k):
      root = build(items)
      return kth_smallest(root, k)
fixtures:
  - id: lc_230_0
    name: "Input [3, 1, 5, null, 2], 2"
    args: [[3, 1, 5, null, 2], 2]
    expected: 2
    comparator_id: exact_equal
  - id: lc_230_1
    name: "Input [7], 1"
    args: [[7], 1]
    expected: 7
    comparator_id: exact_equal
  - id: lc_230_2
    name: "Input [3, 1, 5, null, 2], 4"
    args: [[3, 1, 5, null, 2], 4]
    expected: 5
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Kth Smallest Element in a BST · correctness"
    criteria:
      - "Return the kth smallest value in a valid BST, counting from 1. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Inorder traversal emits BST values in ascending order. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Kth Smallest Element in a BST on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Inorder traversal emits BST values in ascending order."
---

# 230. Kth Smallest Element in a BST

Return the kth smallest value in a valid BST, counting from 1. Trees use level order with null for missing children.

Implement `kth_smallest(root, k)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2], 2` → `2`
- `[7], 1` → `7`
