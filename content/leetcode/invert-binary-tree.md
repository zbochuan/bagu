---
card_id: algo.invert_tree
slug: invert-binary-tree
type: leetcode
title: "Invert Binary Tree"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-226", "二叉树", "翻转二叉树", "invert-binary-tree", "tree", "depth-first-search", "breadth-first-search", "binary-tree"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.invert_tree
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

  def invert_tree(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return levels(invert_tree(root))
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

  def invert_tree(root):
      if root:
          root.left, root.right = (invert_tree(root.right), invert_tree(root.left))
      return root

  def run_case(items):
      root = build(items)
      return levels(invert_tree(root))
fixtures:
  - id: lc_226_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: [3, 5, 1, null, null, 2]
    comparator_id: exact_equal
  - id: lc_226_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_226_2
    name: "Input [3, 1]"
    args: [[3, 1]]
    expected: [3, null, 1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Invert Binary Tree · correctness"
    criteria:
      - "Swap left and right children at every node. Return the root. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Solve both subtrees before attaching them on opposite sides. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace where 2 moves when you invert [3, 1, 5, null, 2]. Why should a second inversion restore the original structure?"
hints:
  - tier: intuition
    content: "Solve both subtrees before attaching them on opposite sides."
---

# 226. Invert Binary Tree

Swap left and right children at every node. Return the root. Trees use level order with null for missing children.

Implement `invert_tree(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `[3, 5, 1, null, null, 2]`
- `[]` → `[]`
