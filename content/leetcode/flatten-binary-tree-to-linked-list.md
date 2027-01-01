---
card_id: algo.flatten_tree
slug: flatten-binary-tree-to-linked-list
type: leetcode
title: "Flatten Binary Tree to Linked List"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-114", "二叉树", "二叉树展开为链表", "flatten-binary-tree-to-linked-list", "stack", "tree", "depth-first-search", "linked-list", "binary-tree"]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.flatten_tree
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

  def flatten_tree(root):
      raise NotImplementedError

  def run_case(items):
      root = build(items)
      flatten_tree(root)
      return levels(root)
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

  def flatten_tree(root):
      while root:
          if root.left:
              end = root.left
              while end.right:
                  end = end.right
              end.right = root.right
              root.right = root.left
              root.left = None
          root = root.right

  def run_case(items):
      root = build(items)
      flatten_tree(root)
      return levels(root)
fixtures:
  - id: lc_114_0
    name: "Input [3, 1, 5, null, 2]"
    args: [[3, 1, 5, null, 2]]
    expected: [3, null, 1, null, 2, null, 5]
    comparator_id: exact_equal
  - id: lc_114_1
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
  - id: lc_114_2
    name: "Input [1, 2]"
    args: [[1, 2]]
    expected: [1, null, 2]
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Flatten Binary Tree to Linked List · correctness"
    criteria:
      - "Rewire the tree in place into a chain of right children following preorder. Every left link must be empty. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Attach the former right subtree after the rightmost node in the left subtree. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "For [3, 1, 5, null, 2], which node should point to 5 after flattening? Explain how you avoid losing the original right subtree."
hints:
  - tier: intuition
    content: "Attach the former right subtree after the rightmost node in the left subtree."
---

# 114. Flatten Binary Tree to Linked List

Rewire the tree in place into a chain of right children following preorder. Every left link must be empty. Trees use level order with null for missing children.

Implement `flatten_tree(root)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2]` → `[3, null, 1, null, 2, null, 5]`
- `[]` → `[]`
