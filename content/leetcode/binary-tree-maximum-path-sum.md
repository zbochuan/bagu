---
card_id: algo.max_path_sum
slug: binary-tree-maximum-path-sum
type: leetcode
title: "Binary Tree Maximum Path Sum"
domain: algorithms
difficulty: hard
tags: ["hot-100", "lc-124", "二叉树", "二叉树中的最大路径和", "binary-tree-maximum-path-sum", "tree", "depth-first-search", "dynamic-programming", "binary-tree", "dp-on-trees"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.max_path_sum
entrypoint: run_case
time_budget_min: 35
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

  def max_path_sum(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return max_path_sum(root)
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

  def max_path_sum(root):
      best = root.val

      def gain(node):
          nonlocal best
          if not node:
              return 0
          l = max(0, gain(node.left))
          r = max(0, gain(node.right))
          best = max(best, node.val + l + r)
          return node.val + max(l, r)
      gain(root)
      return best

  def run_case(items):
      root = build(items)
      return max_path_sum(root)
fixtures:
  - id: lc_124_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: 11
    comparator_id: exact_equal
  - id: lc_124_1
    name: "Input [-4, -1, -5]"
    args: [[-4, -1, -5]]
    expected: -1
    comparator_id: exact_equal
  - id: lc_124_2
    name: "Input [-8, 3, 1, 5, 7]"
    args: [[-8, 3, 1, 5, 7]]
    expected: 15
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Binary Tree Maximum Path Sum · correctness"
    criteria:
      - "Return the largest sum along a nonempty simple path anywhere in a nonempty tree. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Drop negative gains. A path can split at its highest point only. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Binary Tree Maximum Path Sum on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Drop negative gains. A path can split at its highest point only."
---

# 124. Binary Tree Maximum Path Sum

Return the largest sum along a nonempty simple path anywhere in a nonempty tree. Trees use level order with null for missing children.

Implement `max_path_sum(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `11`
- `[-4, -1, -5]` → `-1`
