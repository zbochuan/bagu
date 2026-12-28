---
card_id: algo.is_valid_bst
slug: validate-binary-search-tree
type: leetcode
title: "Validate Binary Search Tree"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-98", "二叉树", "验证二叉搜索树", "validate-binary-search-tree", "tree", "depth-first-search", "binary-search-tree", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.is_valid_bst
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

  def is_valid_bst(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return is_valid_bst(root)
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

  def is_valid_bst(root):

      def valid(node, lo, hi):
          if not node:
              return True
          return lo < node.val < hi and valid(node.left, lo, node.val) and valid(node.right, node.val, hi)
      return valid(root, -float('inf'), float('inf'))

  def run_case(items):
      root = build(items)
      return is_valid_bst(root)
fixtures:
  - id: lc_98_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: true
    comparator_id: exact_equal
  - id: lc_98_1
    name: "Input [4, 2, 6, null, null, 3, 8]"
    args: [[4, 2, 6, null, null, 3, 8]]
    expected: false
    comparator_id: exact_equal
  - id: lc_98_2
    name: "Input [1, 1]"
    args: [[1, 1]]
    expected: false
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Validate Binary Search Tree · correctness"
    criteria:
      - "Determine whether every left descendant is strictly smaller and every right descendant strictly larger than its ancestor. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Propagate an open interval of valid values from all ancestors. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Validate Binary Search Tree on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Propagate an open interval of valid values from all ancestors."
---

# 98. Validate Binary Search Tree

Determine whether every left descendant is strictly smaller and every right descendant strictly larger than its ancestor. Trees use level order with null for missing children.

Implement `is_valid_bst(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `true`
- `[4, 2, 6, null, null, 3, 8]` → `false`
