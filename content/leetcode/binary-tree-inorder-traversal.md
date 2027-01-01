---
card_id: algo.inorder
slug: binary-tree-inorder-traversal
type: leetcode
title: "Binary Tree Inorder Traversal"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-94", "二叉树", "二叉树的中序遍历", "binary-tree-inorder-traversal", "stack", "tree", "depth-first-search", "binary-tree"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.inorder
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

  def inorder(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      return inorder(root)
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

  def inorder(root):
      stack = []
      out = []
      while stack or root:
          while root:
              stack.append(root)
              root = root.left
          root = stack.pop()
          out.append(root.val)
          root = root.right
      return out

  def run_case(items):
      root = build(items)
      return inorder(root)
fixtures:
  - id: lc_94_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: [1, 2, 3, 5]
    comparator_id: exact_equal
  - id: lc_94_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_94_2
    name: "Input [2, null, 1]"
    args: [[2, null, 1]]
    expected: [2, 1]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Binary Tree Inorder Traversal · correctness"
    criteria:
      - "Return values in left, root, right order. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Push the left spine before processing the next root. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "In [3, 1, 5, null, 2], why does 2 appear before 3 even though it is a right child? Show where your traversal returns to 3."
hints:
  - tier: intuition
    content: "Push the left spine before processing the next root."
---

# 94. Binary Tree Inorder Traversal

Return values in left, root, right order. Trees use level order with null for missing children.

Implement `inorder(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `[1, 2, 3, 5]`
- `[]` → `[]`
