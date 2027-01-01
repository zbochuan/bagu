---
card_id: algo.max_depth
slug: maximum-depth-of-binary-tree
type: leetcode
title: "Maximum Depth of Binary Tree"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-104", "二叉树", "二叉树的最大深度", "maximum-depth-of-binary-tree", "tree", "depth-first-search", "breadth-first-search", "binary-tree"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.max_depth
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

  def max_depth(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return max_depth(root)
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

  def max_depth(root):
      if not root:
          return 0
      return 1 + max(max_depth(root.left), max_depth(root.right))

  def run_case(items):
      root = build(items)
      return max_depth(root)
fixtures:
  - id: lc_104_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: 3
    comparator_id: exact_equal
  - id: lc_104_1
    name: "Input []"
    args: [[]]
    expected: 0
    comparator_id: exact_equal
  - id: lc_104_2
    name: "Input [1]"
    args: [[1]]
    expected: 1
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Maximum Depth of Binary Tree · correctness"
    criteria:
      - "Count nodes along the longest root-to-leaf path. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "An empty subtree contributes zero. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For [3, 1, 5, null, 2], which path sets the depth? What value must a missing child contribute so that a single node has depth one?"
hints:
  - tier: intuition
    content: "An empty subtree contributes zero."
---

# 104. Maximum Depth of Binary Tree

Count nodes along the longest root-to-leaf path. Trees use level order with null for missing children.

Implement `max_depth(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `3`
- `[]` → `0`
