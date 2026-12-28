---
card_id: algo.lowest_common_ancestor
slug: lowest-common-ancestor-of-a-binary-tree
type: leetcode
title: "Lowest Common Ancestor of a Binary Tree"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-236", "二叉树", "二叉树的最近公共祖先", "lowest-common-ancestor-of-a-binary-tree", "tree", "depth-first-search", "binary-tree", "lowest-common-ancestor", "binary-lifting"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.lowest_common_ancestor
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

  def lowest_common_ancestor(root, p, q):
      raise NotImplementedError

  def run_case(items, p, q):
      root = build(items)

      def find(node, x):
          if not node or node.val == x:
              return node
          return find(node.left, x) or find(node.right, x)
      return lowest_common_ancestor(root, find(root, p), find(root, q)).val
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

  def lowest_common_ancestor(root, p, q):
      if not root or root is p or root is q:
          return root
      l = lowest_common_ancestor(root.left, p, q)
      r = lowest_common_ancestor(root.right, p, q)
      return root if l and r else l or r

  def run_case(items, p, q):
      root = build(items)

      def find(node, x):
          if not node or node.val == x:
              return node
          return find(node.left, x) or find(node.right, x)
      return lowest_common_ancestor(root, find(root, p), find(root, q)).val
fixtures:
  - id: lc_236_0
    name: "Input [3, 1, 5, null, 2], 1, 2"
    args: [[3, 1, 5, null, 2], 1, 2]
    expected: 1
    comparator_id: exact_equal
  - id: lc_236_1
    name: "Input [3, 1, 5, null, 2], 5, 2"
    args: [[3, 1, 5, null, 2], 5, 2]
    expected: 3
    comparator_id: exact_equal
  - id: lc_236_2
    name: "Input [1, 2], 1, 2"
    args: [[1, 2], 1, 2]
    expected: 1
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Lowest Common Ancestor of a Binary Tree · correctness"
    criteria:
      - "Find the deepest shared ancestor of nodes p and q, allowing a node to be its own ancestor. Both exist. Examples identify nodes by unique value. Return a node. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "When the two subtrees report different targets, their parent connects them. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Lowest Common Ancestor of a Binary Tree on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "When the two subtrees report different targets, their parent connects them."
---

# 236. Lowest Common Ancestor of a Binary Tree

Find the deepest shared ancestor of nodes p and q, allowing a node to be its own ancestor. Both exist. Examples identify nodes by unique value. Return a node. Trees use level order with null for missing children.

Implement `lowest_common_ancestor(root, p, q)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2], 1, 2` → `1`
- `[3, 1, 5, null, 2], 5, 2` → `3`
