---
id: numpy-tensor-ops
title: NumPy Tensor Operations & Broadcasting
domain: ai_coding
tags: [numpy, broadcasting, shapes, linear-algebra, attention]
---

# NumPy Tensor Operations & Broadcasting

Quick reference for implementing neural network primitives in pure NumPy without PyTorch.

## 1. Broadcasting Rules

Two shapes are compatible when, comparing trailing dimensions right-to-left:
1. They are equal, **or**
2. One of them is `1`.

```text
scores: (B, H, Sq, Sk)
pad_mask (key-only): (B, 1, 1, Sk)   # aligns along Sk across all heads and queries
causal_mask:         (1, 1, Sq, Sk)  # or (Sq, Sk), broadcasts over B and H
combined:            (B, 1, 1, Sk) & (1, 1, Sq, Sk) -> (B, 1, Sq, Sk)
```

- Expand dimensions with `None` / `np.newaxis`: `mask[:, None, None, :]`
- Keep dimensions on reductions for broadcasting: `x.max(axis=-1, keepdims=True)`

## 2. Matrix Multiplication & Transposes

| Operation | NumPy idiom | Shape note |
| :--- | :--- | :--- |
| Batched matmul | `a @ b` or `np.matmul(a, b)` | Contracts `a[..., -1]` with `b[..., -2]` |
| Transpose last 2 dims | `np.swapaxes(k, -1, -2)` | Safe for 2D, 3D, and 4D tensors |
| Dot product / einsum | `np.einsum("bhqd,bhkd->bhqk", q, k)` | Explicit indices prevent silent shape bugs |
| Weighted sum | `np.einsum("bhqk,bhkd->bhqd", w, v)` | Same as `w @ v` for 4D tensors |

## 3. Numerical Stability Idioms

```python
# Stable Softmax along last axis
shifted = x - np.max(x, axis=axis, keepdims=True)
exp_x = np.exp(shifted)
probs = exp_x / np.sum(exp_x, axis=axis, keepdims=True)

# Stable Log-Sum-Exp
m = np.max(x, axis=axis, keepdims=True)
lse = m + np.log(np.sum(np.exp(x - m), axis=axis, keepdims=True))
```

- For boolean masks (`True` = keep, `False` = mask out):
  `np.where(mask, scores, -1e9)` (or `-np.inf`, watching out for all-masked rows producing `NaN` in `softmax`).
- Avoid `float16` overflow during intermediate reductions; compute reductions in `float32`/`float64` and cast back if required.

## 4. Gather & Scatter Patterns

```python
# Row-wise gather: pick column idx[i] from row i
vals = x[np.arange(x.shape[0]), idx]

# Advanced indexing along last axis with 2D+ indices
rows = np.arange(x.shape[0])[:, None]
gathered = x[rows, idx_2d]

# Accumulate updates with repeated indices (NOTE: += drops duplicates!)
out = np.zeros(num_bins, dtype=values.dtype)
np.add.at(out, indices, values)
```

## 5. Normalization Primitives

```python
# LayerNorm along last axis
mean = np.mean(x, axis=-1, keepdims=True)
var = np.var(x, axis=-1, keepdims=True)  # population variance (ddof=0)
norm = (x - mean) / np.sqrt(var + eps)
out = norm * gamma + beta
```
