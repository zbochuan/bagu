---
card_id: algo.build_tree
slug: construct-binary-tree-from-preorder-and-inorder-traversal
type: leetcode
title: "Construct Binary Tree from Preorder and Inorder Traversal"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-105", "二叉树", "从前序与中序遍历序列构造二叉树", "construct-binary-tree-from-preorder-and-inorder-traversal", "tree", "array", "hash-table", "divide-and-conquer", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.build_tree
entrypoint: run_case
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  class TreeNode:

      def __init__(self, val=0, left=None, right=None):
          self.val, self.left, self.right = (val, left, right)

  def levels(root):
      queue = [root]
      out = []
      for node in queue:
          out.append(node.val if node else None)
          if node:
              queue.extend([node.left, node.right])
      while out and out[-1] is None:
          out.pop()
      return out

  def build_tree(preorder, inorder):
      raise NotImplementedError

  def run_case(preorder, inorder):
      return levels(build_tree(preorder, inorder))
solution_code: |
  class TreeNode:

      def __init__(self, val=0, left=None, right=None):
          self.val, self.left, self.right = (val, left, right)

  def levels(root):
      queue = [root]
      out = []
      for node in queue:
          out.append(node.val if node else None)
          if node:
              queue.extend([node.left, node.right])
      while out and out[-1] is None:
          out.pop()
      return out

  def build_tree(preorder, inorder):
      pos = {x: i for i, x in enumerate(inorder)}
      values = iter(preorder)

      def make(l, r):
          if l >= r:
              return None
          x = next(values)
          mid = pos[x]
          return TreeNode(x, make(l, mid), make(mid + 1, r))
      return make(0, len(inorder))

  def run_case(preorder, inorder):
      return levels(build_tree(preorder, inorder))
fixtures:
  - id: lc_105_0
    name: "Input [3, 1, 2, 5], [1, 2, 3, 5]"
    args: [[3, 1, 2, 5], [1, 2, 3, 5]]
    expected: [3, 1, 5, null, 2]
    comparator_id: exact_equal
  - id: lc_105_1
    name: "Input [1], [1]"
    args: [[1], [1]]
    expected: [1]
    comparator_id: exact_equal
  - id: lc_105_2
    name: "Input [1, 2], [1, 2]"
    args: [[1, 2], [1, 2]]
    expected: [1, null, 2]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Construct Binary Tree from Preorder and Inorder Traversal · correctness"
    criteria:
      - "Reconstruct the binary tree with these traversals and unique values. Return its root. Tests show level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Take the next preorder value as root. Its inorder position partitions the remaining ranges. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Construct Binary Tree from Preorder and Inorder Traversal on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Take the next preorder value as root. Its inorder position partitions the remaining ranges."
---

# 105. Construct Binary Tree from Preorder and Inorder Traversal

Reconstruct the binary tree with these traversals and unique values. Return its root. Tests show level order with null for missing children.

Implement `build_tree(preorder, inorder)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 2, 5], [1, 2, 3, 5]` → `[3, 1, 5, null, 2]`
- `[1], [1]` → `[1]`
