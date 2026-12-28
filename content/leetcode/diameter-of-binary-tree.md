---
card_id: algo.diameter
slug: diameter-of-binary-tree
type: leetcode
title: "Diameter of Binary Tree"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-543", "二叉树", "二叉树的直径", "diameter-of-binary-tree", "tree", "depth-first-search", "binary-tree", "dp-on-trees"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.diameter
entrypoint: run_case
time_budget_min: 12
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

  def diameter(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return diameter(root)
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

  def diameter(root):
      best = 0

      def height(node):
          nonlocal best
          if not node:
              return 0
          l, r = (height(node.left), height(node.right))
          best = max(best, l + r)
          return 1 + max(l, r)
      height(root)
      return best

  def run_case(items):
      root = build(items)
      return diameter(root)
fixtures:
  - id: lc_543_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_543_1
    name: "Input [1]"
    args: [[1]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_543_2
    name: "Input [1, 2, 3, 4, 5]"
    args: [[1, 2, 3, 4, 5]]
    expected: 3
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Diameter of Binary Tree · correctness"
    criteria:
      - "Return the maximum number of edges on a simple path between two nodes. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Combine the two heights locally but return only the larger height to the parent. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Diameter of Binary Tree on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Combine the two heights locally but return only the larger height to the parent."
---

# 543. Diameter of Binary Tree

Return the maximum number of edges on a simple path between two nodes. Trees use level order with null for missing children.

Implement `diameter(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `3`
- `[1]` → `0`
