---
card_id: algo.level_order
slug: binary-tree-level-order-traversal
type: leetcode
title: "Binary Tree Level Order Traversal"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-102", "二叉树", "二叉树的层序遍历", "binary-tree-level-order-traversal", "tree", "breadth-first-search", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.level_order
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

  def level_order(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return level_order(root)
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

  def level_order(root):
      out = []
      row = [root] if root else []
      while row:
          out.append([node.val for node in row])
          row = [child for node in row for child in (node.left, node.right) if child]
      return out

  def run_case(items):
      root = build(items)
      return level_order(root)
fixtures:
  - id: lc_102_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: [[3], [1, 5], [2]]
    comparator_id: exact_equal
  - id: lc_102_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_102_2
    name: "Input [7]"
    args: [[7]]
    expected: [[7]]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Binary Tree Level Order Traversal · correctness"
    criteria:
      - "Return a list of rows, each containing values from left to right. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Collect all children of the current frontier for the next row. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Binary Tree Level Order Traversal on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Collect all children of the current frontier for the next row."
---

# 102. Binary Tree Level Order Traversal

Return a list of rows, each containing values from left to right. Trees use level order with null for missing children.

Implement `level_order(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `[[3], [1, 5], [2]]`
- `[]` → `[]`
