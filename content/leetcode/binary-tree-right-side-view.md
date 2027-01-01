---
card_id: algo.right_view
slug: binary-tree-right-side-view
type: leetcode
title: "Binary Tree Right Side View"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-199", "二叉树", "二叉树的右视图", "binary-tree-right-side-view", "tree", "depth-first-search", "breadth-first-search", "binary-tree"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.right_view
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

  def right_view(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return right_view(root)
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

  def right_view(root):
      out = []
      row = [root] if root else []
      while row:
          out.append(row[-1].val)
          row = [child for node in row for child in (node.left, node.right) if child]
      return out

  def run_case(items):
      root = build(items)
      return right_view(root)
fixtures:
  - id: lc_199_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: [3, 5, 2]
    comparator_id: exact_equal
  - id: lc_199_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_199_2
    name: "Input [2, 1]"
    args: [[2, 1]]
    expected: [2, 1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Binary Tree Right Side View · correctness"
    criteria:
      - "List the rightmost visible node value at each depth, top down. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Visit each level from left to right and record its final node. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "In [3, 1, 5, null, 2], why is 2 visible from the right even though it belongs to the root’s left subtree?"
hints:
  - tier: intuition
    content: "Visit each level from left to right and record its final node."
---

# 199. Binary Tree Right Side View

List the rightmost visible node value at each depth, top down. Trees use level order with null for missing children.

Implement `right_view(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `[3, 5, 2]`
- `[]` → `[]`
