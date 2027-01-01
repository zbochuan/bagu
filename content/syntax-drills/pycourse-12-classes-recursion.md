---
card_id: pycourse.12_classes_recursion
slug: pycourse-12-classes-recursion
type: syntax_drill
title: "12 · Classes, Nodes & Recursion (nonlocal)"
domain: python_basics
difficulty: medium
tags: [python-course, python-syntax, lesson-12]
content_revision: 2
rubric_revision: 2
source: seed
skill_ids:
  - python.classes_recursion
  - algo.tree
task_key: pycourse.12_classes_recursion
entrypoint: tree_height_and_max
time_budget_min: 10
cheatsheet_refs:
  - cheatsheets/python-syntax-crash-course.md
starter_code: |
  class TreeNode:
      def __init__(self, val=0, left=None, right=None):
          self.val = val
          self.left = left
          self.right = right

  def tree_height_and_max(values):
      raise NotImplementedError
solution_code: |
  class TreeNode:
      def __init__(self, val=0, left=None, right=None):
          self.val = val
          self.left = left
          self.right = right

  def tree_height_and_max(values):
      if not values or values[0] is None:
          return [0, None]
      nodes = [TreeNode(v) if v is not None else None for v in values]
      for i, node in enumerate(nodes):
          if node is None:
              continue
          left_i = 2 * i + 1
          right_i = 2 * i + 2
          if left_i < len(nodes):
              node.left = nodes[left_i]
          if right_i < len(nodes):
              node.right = nodes[right_i]

      best = float("-inf")

      def dfs(node):
          nonlocal best
          if node is None:
              return 0
          best = max(best, node.val)
          return 1 + max(dfs(node.left), dfs(node.right))

      height = dfs(nodes[0])
      return [height, best]
fixtures:
  - id: tree_basic
    name: Balanced tree with missing leaf
    kwargs:
      values: [3, 9, 20, null, null, 15, 7]
    expected: [3, 20]
    comparator_id: exact_equal
  - id: tree_negative
    name: All negative values
    kwargs:
      values: [-10, -5, -20]
    expected: [2, -5]
    comparator_id: exact_equal
  - id: tree_empty
    name: Empty list
    kwargs:
      values: []
    expected: [0, null]
    comparator_id: exact_equal
  - id: tree_single
    name: Single node
    kwargs:
      values: [42]
    expected: [1, 42]
    comparator_id: exact_equal
rubric:
  - id: classes_recursion_core
    skill_id: python.classes_recursion
    required: true
    title: Build nodes and track the maximum
    criteria:
      - Link the supplied node objects by index. Track the largest reachable value even when all values are negative, and handle the empty tree.
  - id: tree_depth
    skill_id: algo.tree
    title: Compute the height of a tree
    criteria:
      - Give a missing child height zero. Explain why a node adds one to the deeper child’s height, including when only one child exists.
hints:
  - tier: intuition
    content: Build the `TreeNode` list first, wire up left/right children by index, then run a simple recursive DFS that updates an outer `best` variable.
  - tier: key_api
    content: "Initialize `best = float(\"-inf\")` and declare `nonlocal best` inside `def dfs(node):` before reassigning `best = max(best, node.val)`."
  - tier: pseudocode
    content: |
      1. If `not values or values[0] is None`: return `[0, None]`.
      2. Convert entries to `TreeNode(v)` or `None` and attach `2*i+1` / `2*i+2`.
      3. Set `best = float("-inf")` and define `dfs(node)` with `nonlocal best` returning `1 + max(dfs(node.left), dfs(node.right))`.
      4. Return `[dfs(nodes[0]), best]`.
---

# Lesson 12 · Classes, Nodes & Recursion (`nonlocal`) (10m)

## Syntax Quick Reference

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val            # `self` is explicit first parameter
        self.left = left
        self.right = right

def solve(root):
    best = float("-inf")          # works even when all values are negative!
    def dfs(node):
        nonlocal best             # required to REASSIGN outer variable
        if node is None:
            return 0
        best = max(best, node.val)
        return 1 + max(dfs(node.left), dfs(node.right))
    return dfs(root), best
```

## Task

Implement `tree_height_and_max(values)` using the supplied `TreeNode`. The root is at index `0` and children of `i` are at `2*i+1` and `2*i+2`. A missing node is `None`. Return `[height, max_val]`, counting nodes along the longest root-to-leaf path. An empty tree returns `[0, None]`.

**Example** `[-5, -2, -8]` → `[2, -2]`.
