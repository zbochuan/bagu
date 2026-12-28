---
card_id: algo.decode_string
slug: decode-string
type: leetcode
title: "Decode String"
domain: algorithms
difficulty: medium
tags: ["hot-100", "lc-394", "栈", "字符串解码", "decode-string", "stack", "recursion", "string"]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids: [algo.stack]
task_key: algo.decode_string
entrypoint: decode_string
time_budget_min: 22
cheatsheet_refs: [cheatsheets/python-collections-algo.md]
starter_code: |
  def decode_string(s):
      raise NotImplementedError
solution_code: |
  def decode_string(s):
      stack = []
      text = ''
      k = 0
      for c in s:
          if c.isdigit():
              k = 10 * k + int(c)
          elif c == '[':
              stack.append((text, k))
              text, k = ('', 0)
          elif c == ']':
              prefix, n = stack.pop()
              text = prefix + text * n
          else:
              text += c
      return text
fixtures:
  - id: lc_394_0
    name: "Input \"2[a2[b]]z\""
    args: ["2[a2[b]]z"]
    expected: "abbabbz"
    comparator_id: exact_equal
  - id: lc_394_1
    name: "Input \"10[x]\""
    args: ["10[x]"]
    expected: "xxxxxxxxxx"
    comparator_id: exact_equal
  - id: lc_394_2
    name: "Input \"a2[b]3[c]\""
    args: ["a2[b]3[c]"]
    expected: "abbccc"
    comparator_id: exact_equal
rubric:
  - id: correctness
    skill_id: algo.stack
    title: "Decode String · correctness"
    criteria:
      - "Expand valid nested expressions of the form count[letters]. Counts can contain several digits. Letters outside brackets appear once."
  - id: reasoning
    skill_id: algo.stack
    title: Explain the invariant and cost
    criteria:
      - "At an opening bracket save the prefix and count. Restore them at its matching close. Explain why your approach works and bound its time and space."
follow_up_prompts:
  - "Trace Decode String on the second example. Which step ensures correctness?"
hints:
  - tier: intuition
    content: "At an opening bracket save the prefix and count. Restore them at its matching close."
---

# 394. Decode String

Expand valid nested expressions of the form count[letters]. Counts can contain several digits. Letters outside brackets appear once.

Implement `decode_string(s)`.

## Examples

- `"2[a2[b]]z"` → `"abbabbz"`
- `"10[x]"` → `"xxxxxxxxxx"`
