---
card_id: bagu.flash_attention
slug: flash-attention
type: bagu
title: FlashAttention, Tiling & Online Softmax
domain: transformers
difficulty: hard
tags: [flash-attention, cuda, sram, hbm, online-softmax]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - attention.flash
  - systems.memory_bandwidth
task_key: bagu.flash_attention
time_budget_min: 15
cheatsheet_refs:
  - cheatsheets/transformer-math-shapes.md
rubric:
  - id: io_bottleneck
    skill_id: systems.memory_bandwidth
    required: true
    title: Standard attention HBM I/O bottleneck
    criteria:
      - Explain that standard attention materializes O(N^2) score and probability matrices in HBM, making it memory-bandwidth bound even though FLOPs stay O(N^2 d).
  - id: online_softmax
    skill_id: attention.flash
    required: true
    title: Online softmax rescaling across tiles
    criteria:
      - Explain maintaining running row max m_i and denominator l_i per Q tile and rescaling the previous accumulator when a larger max arrives in a new K/V tile.
      - Confirm output is mathematically exact (up to floating-point rounding), not an approximation.
  - id: recomputation_backward
    skill_id: attention.flash
    required: false
    title: Backward pass recomputation
    criteria:
      - Explain saving only O(N) logsumexp statistics (L) and recomputing attention weights per tile during backward instead of storing the N x N matrix.
follow_up_prompts:
  - Does FlashAttention reduce total FLOPs or HBM memory traffic? Why is it still faster on GPUs?
  - Derive the online softmax update when combining a running state (m_old, l_old, O_old) with a new tile (m_new, l_new, P_new V_new).
  - In FlashAttention's backward pass, what gets saved from forward instead of the N x N attention matrix?
  - How does FlashAttention-2 improve occupancy/parallelism over FlashAttention-1?
hints:
  - tier: outline
    content: |-
      **Outline dimensions** *(topic labels only)*:
      - Standard attention bottleneck
      - Tiling & execution strategy
      - Exactness across tiles
      - Backward memory strategy
      - Version-to-version scheduling trade-offs
  - tier: intuition
    content: Standard attention bounces an N x N matrix between SRAM and HBM three times (QK^T, softmax, PV). Tiling fuses all three so the N x N block never leaves SRAM.
  - tier: key_api
    content: Running max m_new = max(m_old, max(tile)), rescale factor exp(m_old - m_new).
reference_answer:
  intuition: >-
    Standard attention does O(N^2 d) FLOPs, which modern GPUs compute fast, yet it
    keeps bouncing the huge N x N score/probability matrix between slow HBM and fast
    on-chip SRAM. FlashAttention tiles Q, K, V into SRAM-sized blocks and fuses
    QK^T, softmax, and PV using online softmax rescaling so the N x N matrix is
    never written to HBM.
  diagram_format: ascii
  diagram: |
    Standard Attention (3 HBM round-trips, O(N^2) VRAM):
      Q, K --[HBM]--> S = QK^T --[write/read HBM]--> P = softmax(S) --[write/read HBM]--> O = PV

    FlashAttention (fused SRAM tiling, O(N) VRAM):
      for Q_i tile in SRAM:
        for K_j, V_j tile in SRAM:
          S_ij = Q_i K_j^T / sqrt(d)
          m_new = max(m_i, rowmax(S_ij))
          alpha = exp(m_i - m_new)
          l_i   = alpha * l_i + rowsum(exp(S_ij - m_new))
          O_i   = alpha * O_i + exp(S_ij - m_new) @ V_j
          m_i   = m_new
        O_i = O_i / l_i   # write only O_i and L_i = m_i + log(l_i) to HBM
  spoken_script:
    conclusion: >-
      FlashAttention is faster not because it lowers FLOPs, but because it is
      IO-aware: it fuses attention in SRAM via tiling and online softmax so HBM
      traffic and memory drop from O(N^2) to O(N) with mathematically exact output.
    mechanism: >-
      In standard attention, S=QK^T and P=softmax(S) both materialize as N x N
      matrices in HBM (e.g. for B=4, H=32, N=8192 in FP16, one matrix is ~16 GB),
      so tensor cores stall on HBM bandwidth. FlashAttention splits Q into blocks
      of size B_r and K/V into B_c sized to fit in SM SRAM (~100-228 KB). The
      blocker is softmax's global row normalization; online softmax resolves it by
      tracking a running row max m_i and running denominator l_i. When a new K_j/V_j
      tile arrives with a higher max m_new, we rescale the accumulated output O_i
      and l_i by exp(m_old - m_new) before adding the new tile's contribution, and
      divide by l_i once at the end. In backward pass, instead of saving N x N
      attention weights, forward saves only the O(N) logsumexp vector L_i = m_i +
      log(l_i), and backward recomputes P_ij on the fly inside SRAM.
    tradeoffs: >-
      You trade slightly more compute (recomputing P_ij in backward) for a massive
      reduction in slow HBM I/O, which is a net win on memory-bandwidth-bound GPUs.
      FlashAttention-2 flips the loop order (outer loop over Q blocks, parallelized
      across sequence blocks rather than K/V) to avoid atomic/HBM accumulator updates,
      cuts non-matmul FLOPs by dividing by l_i only at the end, and optimizes warp
      work partitioning. It still scales quadratically in FLOPs for very long
      contexts, where ring attention or sparse/linear patterns take over.
  pitfalls:
    - pitfall: Saying FlashAttention reduces attention complexity from O(N^2) to O(N) compute.
      better: Total FLOPs stay O(N^2 d); only HBM memory footprint and dominant traffic drop to O(N) via tiling and recomputation.
    - pitfall: Calling FlashAttention an approximate attention algorithm because it processes tiles.
      better: Online softmax rescaling makes it mathematically exact up to standard floating-point rounding.
    - pitfall: Forgetting how backward works without storing the N x N matrix P.
      better: Save O(N) logsumexp L = m + log(l) from forward and recompute P_ij per tile in SRAM during backward.
---

# FlashAttention, Tiling & Online Softmax

Walk through why **FlashAttention** achieves large speedups and $O(N)$ memory usage without approximating attention.

### Key Concepts to Cover
- IO-awareness: HBM vs. on-chip SRAM bandwidth and capacity
- Tiling `Q`, `K`, `V` blocks and fused kernel execution
- Online softmax rescaling invariance
- Backward recomputation using saved `logsumexp` stats
- FlashAttention-2 outer loop & warp-level scheduling improvements
