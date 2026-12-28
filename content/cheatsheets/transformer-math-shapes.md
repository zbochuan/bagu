---
id: transformer-math-shapes
title: Transformer Math, Shapes & Memory Formulas
domain: transformers
tags: [transformer, attention, kv-cache, rope, flash-attention, scaling]
---

# Transformer Math, Shapes & Memory Formulas

Core equations, tensor dimensions, and memory accounting for modern decoder-only LLMs.

## 1. Scaled Dot-Product Attention

$$\text{Attention}(Q, K, V) = \text{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}} + M\right)V$$

Why scale by $\frac{1}{\sqrt{d_k}}$?
If entries of $q, k \in \mathbb{R}^{d_k}$ are i.i.d. with mean $0$ and variance $1$:
- $\mathbb{E}[q \cdot k] = 0$
- $\text{Var}(q \cdot k) = \sum_{i=1}^{d_k} \text{Var}(q_i k_i) = d_k$
- Without scaling, large dot products push `softmax` into flat saturation regions where gradients vanish toward $0$.

Shapes (Multi-Head Attention):
- $Q$: $(B, H, S_q, d_k)$
- $K, V$: $(B, H, S_k, d_k)$ (with GQA: $H_{kv} < H$, repeated over query groups)
- Scores $QK^\top$: $(B, H, S_q, S_k)$
- Output: $(B, H, S_q, d_k)$

## 2. Rotary Position Embeddings (RoPE)

Rotate consecutive pairs $(x_{2i}, x_{2i+1})$ at token position $m$ by angle $m \theta_i$:
$$\theta_i = \text{base}^{-2i / d}, \quad i \in [0, d/2 - 1]$$
$$\begin{pmatrix} x'_{2i} \\ x'_{2i+1} \end{pmatrix} = \begin{pmatrix} x_{2i}\cos(m\theta_i) - x_{2i+1}\sin(m\theta_i) \\ x_{2i}\sin(m\theta_i) + x_{2i+1}\cos(m\theta_i) \end{pmatrix}$$

Key property: $(R_m q)^\top (R_n k) = q^\top R_{n-m} k$, so dot products encode **relative position** $(n - m)$.

## 3. KV Cache Memory Formula

Per token, across all layers:
$$\text{KV bytes} = 2 \times L \times B \times S \times n_{kv} \times d_h \times b$$
where:
- $2$: K and V tensors
- $L$: number of transformer layers
- $B$: batch size, $S$: sequence length
- $n_{kv}$: KV heads (MHA = $n_q$, GQA < $n_q$, MQA = $1$)
- $d_h$: head dimension
- $b$: bytes per element (FP16/BF16 = 2, FP8/INT8 = 1)

## 4. Cross-Entropy with Logits

$$\text{CE}(z, y) = -\log\frac{e^{z_y}}{\sum_j e^{z_j}} = \text{logsumexp}(z) - z_y$$

Always subtract $m = \max_j z_j$ before `exp`:
$$\text{logsumexp}(z) = m + \log\sum_j e^{z_j - m}$$

## 5. Arithmetic Intensity & FlashAttention

- Standard attention materializes the $N \times N$ score/probability matrices in HBM ($O(N^2)$ memory traffic).
- FlashAttention tiles $Q, K, V$ in SRAM using **online softmax** (tracking running max $m_i$ and normalizing factor $\ell_i$), reducing HBM reads/writes to $O(N^2 d / M)$ with exact equivalence up to floating-point rounding.
