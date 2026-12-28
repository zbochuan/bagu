---
card_id: algo.sorted_array_to_bst
slug: convert-sorted-array-to-binary-search-tree
type: leetcode
title: "Convert Sorted Array to Binary Search Tree"
domain: algorithms
difficulty: easy
tags: ["hot-100", "lc-108", "二叉树", "将有序数组转换为二叉搜索树", "convert-sorted-array-to-binary-search-tree", "tree", "binary-search-tree", "array", "divide-and-conquer", "binary-tree"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.tree]
task_key: algo.sorted_array_to_bst
entrypoint: run_case
time_budget_min: 12
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  class TreeNode:

      def __init__(self, val=0, left=None, right=None):
          self.val, self.left, self.right = (val, left, right)

  def sorted_array_to_bst(nums):
      raise NotImplementedError

  def run_case(nums):
      out = []

      def check(node):
          if not node:
              return 0
          l = check(node.left)
          out.append(node.val)
          r = check(node.right)
          assert abs(l - r) <= 1
          return 1 + max(l, r)
      check(sorted_array_to_bst(nums))
      return out
solution_code: |
  class TreeNode:

      def __init__(self, val=0, left=None, right=None):
          self.val, self.left, self.right = (val, left, right)

  def sorted_array_to_bst(nums):

      def make(l, r):
          if l >= r:
              return None
          mid = (l + r) // 2
          return TreeNode(nums[mid], make(l, mid), make(mid + 1, r))
      return make(0, len(nums))

  def run_case(nums):
      out = []

      def check(node):
          if not node:
              return 0
          l = check(node.left)
          out.append(node.val)
          r = check(node.right)
          assert abs(l - r) <= 1
          return 1 + max(l, r)
      check(sorted_array_to_bst(nums))
      return out
fixtures:
  - id: lc_108_0
    name: "Input [-4, 1, 3, 8]"
    args: [[-4, 1, 3, 8]]
    expected: [-4, 1, 3, 8]
    comparator_id: exact_equal
  - id: lc_108_1
    name: "Input [1]"
    args: [[1]]
    expected: [1]
    comparator_id: exact_equal
  - id: lc_108_2
    name: "Input []"
    args: [[]]
    expected: []
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.tree
    title: "Convert Sorted Array to Binary Search Tree · correctness"
    criteria:
      - "Construct a height-balanced binary search tree from strictly ascending numbers. Return a TreeNode or None. The adapter checks balance at every node and returns the inorder values."
  - id: reasoning
    skill_id: algo.tree
    title: Explain the invariant and cost
    criteria:
      - "Choose a middle index so that the two halves differ in size by at most one. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Convert Sorted Array to Binary Search Tree on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "Choose a middle index so that the two halves differ in size by at most one."
---

# 108. Convert Sorted Array to Binary Search Tree

Construct a height-balanced binary search tree from strictly ascending numbers. Return a TreeNode or None. The adapter checks balance at every node and returns the inorder values.

Implement `sorted_array_to_bst(nums)`. The supplied run_case adapter converts the example format for local tests.

## Examples

- `[-4, 1, 3, 8]` → `[-4, 1, 3, 8]`
- `[1]` → `[1]`
