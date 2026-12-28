---
card_id: algo.path_sum
slug: path-sum-iii
type: leetcode
title: "Path Sum III"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-437", "二叉树", "路径总和 III", "path-sum-iii", "tree", "depth-first-search", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.path_sum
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

  def path_sum(root, target):
      raise NotImplementedError

  def run_case(items, target):
      root = build(items)
      return path_sum(root, target)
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

  def path_sum(root, target):
      freq = {0: 1}

      def walk(node, s):
          if not node:
              return 0
          s += node.val
          count = freq.get(s - target, 0)
          freq[s] = freq.get(s, 0) + 1
          count += walk(node.left, s) + walk(node.right, s)
          freq[s] -= 1
          return count
      return walk(root, 0)

  def run_case(items, target):
      root = build(items)
      return path_sum(root, target)
fixtures:
  - id: lc_437_0
    name: "Input [3, 1, 5, null, 2], 3"
    args: [[3, 1, 5, null, 2], 3]
    expected: 2
    comparator_id: exact_equal
  - id: lc_437_1
    name: "Input [0, 0, 0], 0"
    args: [[0, 0, 0], 0]
    expected: 5
    comparator_id: exact_equal
  - id: lc_437_2
    name: "Input [1, -1], 0"
    args: [[1, -1], 0]
    expected: 1
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Path Sum III · correctness"
    criteria:
      - "Count downward paths whose values sum to target. Paths can begin and end at any node. Trees use level order with null for missing children."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Count prefix sums along the current branch only. Undo each insertion on return. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Path Sum III on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Count prefix sums along the current branch only. Undo each insertion on return."
---

# 437. Path Sum III

Count downward paths whose values sum to target. Paths can begin and end at any node. Trees use level order with null for missing children.

Implement `path_sum(root, target)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[3, 1, 5, null, 2], 3` → `2`
- `[0, 0, 0], 0` → `5`
