---
card_id: bagu.flash_attention
slug: flash-attention
type: bagu
title: FlashAttention, Tiling & Online Softmax
domain: transformers
difficulty: hard
tags: [flash-attention, cuda, sram, hbm, online-softmax]
content_revision: 1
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
---

# FlashAttention, Tiling & Online Softmax

Walk through why **FlashAttention** achieves large speedups and $O(N)$ memory usage without approximating attention.

### Key Concepts to Cover
- IO-awareness: HBM vs. on-chip SRAM bandwidth and capacity
- Tiling `Q`, `K`, `V` blocks and fused kernel execution
- Online softmax rescaling invariance
- Backward recomputation using saved `logsumexp` stats
- FlashAttention-2 outer loop & warp-level scheduling improvements
