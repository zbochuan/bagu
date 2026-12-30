---
id: python-syntax-crash-course
title: Python 3.12 Syntax Crash Course (2h Track)
domain: python_basics
tags: [python, python-course, syntax, cheatsheet, interview]
---

# Python 3.12 Syntax Crash Course (2-Hour Track)

Fast reference for experienced programmers moving from C++, Java, Go, or JS to Python 3.12 for coding interviews.

## 1. Variables, Operators & Strings

```python
x = 7 // 2          # integer floor division -> 3  (NOT 3.5!)
r = 7 % 2           # modulo -> 1
p = 2 ** 10         # power -> 1024
flag = x is None    # always use `is None` / `is not None`
a, b = 1, 2         # tuple assignment
a, b = b, a         # swap in one line

s = "  hello world  ".strip()   # "hello world"
parts = s.split()               # ["hello", "world"]
joined = "-".join(parts)        # "hello-world"
msg = f"val={x}, ok={flag}"     # f-string interpolation
```

## 2. Lists, Negative Indexing & Slicing

```python
nums = [10, 20, 30, 40, 50]
nums[-1]            # 50 (last element)
nums[1:4]           # [20, 30, 40] (start inclusive, stop exclusive)
nums[-2:]           # [40, 50] (last 2)
nums[:-2]           # [10, 20, 30] (all except last 2)
nums[::-1]          # [50, 40, 30, 20, 10] (reversed copy)
copy = nums[:]      # shallow copy
nums.append(60)     # O(1) push back
nums.pop()          # O(1) pop back
```

## 3. Loops: `range`, `enumerate`, `zip`

```python
for i in range(n):               # 0, 1, ..., n-1
    pass
for i in range(n - 1, -1, -1):   # reverse: n-1 down to 0
    pass
for i, val in enumerate(nums):   # index + value together
    pass
for a, b in zip(xs, ys):         # lockstep iteration
    pass
```

## 4. Dicts (`{}`) & Sets (`set()`)

```python
seen = {}                        # empty dict
if target - x in seen:           # O(1) key membership check
    return [seen[target - x], i]
seen[x] = i                      # insert/update
count = seen.get(x, 0)           # safe lookup with default
for k, v in seen.items():        # iterate key + value
    pass

s = set()                        # MUST use set(), {} is an empty dict!
s.add(x)
common = a & b                   # intersection
only_a = a - b                   # difference
both = a | b                     # union
```

## 5. Tuples, Unpacking & Safe Defaults

```python
pair = (name, score)             # immutable, hashable (can be dict key)
def stats(nums, out=None):       # NEVER use out=[] as default!
    if out is None:
        out = []
    return min(nums), max(nums)  # returns a tuple (lo, hi)
lo, hi = stats([3, 1, 5])
```

## 6. Comprehensions & Generators

```python
evens = [x for x in nums if x % 2 == 0]
sq_map = {x: x * x for x in nums}
total = sum(x for x in nums if x > 0)
has_neg = any(x < 0 for x in nums)
all_pos = all(x > 0 for x in nums)
```

## 7. Sorting & `key=lambda`

```python
# Returns a NEW list; original is untouched
ranked = sorted(items, key=lambda x: (-x[1], x[0]))
# In-place sort (returns None!)
items.sort(key=lambda x: x[0], reverse=True)
```

## 8. `collections`: `Counter`, `defaultdict`, `deque`

```python
from collections import Counter, defaultdict, deque

freq = Counter(nums)             # dict of counts; missing key -> 0
groups = defaultdict(list)       # auto-initializes [] on missing key
groups[key].append(val)

q = deque([start])               # O(1) double-ended queue
q.append(nxt)                    # push right
cur = q.popleft()                # pop left O(1) (list.pop(0) is O(n)!)
```

## 9. `heapq` & `bisect`

```python
import bisect, heapq

# Min-heap only (negate values for max-heap)
heap = []
heapq.heappush(heap, val)
smallest = heapq.heappop(heap)
k_small = heapq.nsmallest(k, nums)

# Binary search on sorted list
idx = bisect.bisect_left(arr, target)   # first index >= target
```

## 10. Classes, Recursion & `nonlocal`

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def solve(root):
    best = float("-inf")
    def dfs(node):
        nonlocal best            # required to REASSIGN outer variable
        if node is None:
            return 0
        best = max(best, node.val)
        return 1 + max(dfs(node.left), dfs(node.right))
    return dfs(root), best
```

## Top 5 Python Interview Gotchas

1. **`{}` is a dict, not a set** — always write `set()` for an empty set.
2. **Check before insert** in Two-Sum style dict lookups so `[3, 3]` with `target = 6` doesn't reuse index `0`.
3. **Never write `def f(x=[])`** — default mutable arguments are shared across calls. Use `None`.
4. **`list.sort()` returns `None`** — use `sorted(lst)` when you need the returned list.
5. **Reassigning an enclosing variable in a nested `def` requires `nonlocal`** (or mutating a container).
