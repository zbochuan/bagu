---
card_id: algo.is_symmetric
slug: symmetric-tree
type: leetcode
title: "Symmetric Tree"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-101", "二叉树", "对称二叉树", "symmetric-tree", "tree", "depth-first-search", "breadth-first-search", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.is_symmetric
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

  def is_symmetric(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return is_symmetric(root)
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

  def is_symmetric(root):

      def mirror(a, b):
          if not a or not b:
              return a is b
          return a.val == b.val and mirror(a.left, b.right) and mirror(a.right, b.left)
      return mirror(root, root)

  def run_case(items):
      root = build(items)
      return is_symmetric(root)
fixtures:
  - id: lc_101_0
    name: "Input [1, 3, 3, null, 2, 2]"
    args: [[1, 3, 3, null, 2, 2]]
    expected: true
    comparator_id: exact_equal
  - id: lc_101_1
    name: "Input [1, 2, 2, 3, null, 3]"
    args: [[1, 2, 2, 3, null, 3]]
    expected: false
    comparator_id: exact_equal
  - id: lc_101_2
    name: "Input [1]"
    args: [[1]]
    expected: true
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Symmetric Tree · correctness"
    criteria:
      - "Check whether the two halves mirror one another in structure and value. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Compare the outer children together and the inner children together. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Symmetric Tree on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Compare the outer children together and the inner children together."
---

# 101. Symmetric Tree

Check whether the two halves mirror one another in structure and value. Trees use level order with null for missing children.

Implement `is_symmetric(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[1, 3, 3, null, 2, 2]` → `true`
- `[1, 2, 2, 3, null, 3]` → `false`
