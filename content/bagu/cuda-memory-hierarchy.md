---
card_id: bagu.cuda_memory_hierarchy
slug: cuda-memory-hierarchy
type: bagu
title: GPU / CUDA Memory Hierarchy & Roofline Analysis
domain: systems
difficulty: medium
tags: [cuda, gpu, hbm, sram, roofline, arithmetic-intensity]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - systems.memory_bandwidth
  - systems.gpu_architecture
task_key: bagu.cuda_memory_hierarchy
time_budget_min: 12
rubric:
  - id: hierarchy_levels
    skill_id: systems.gpu_architecture
    required: true
    title: Memory hierarchy tiers and relative speed/size
    criteria:
      - Order registers, shared memory/L1 (SRAM per SM), L2 cache, and HBM/global memory correctly by capacity and latency/bandwidth.
      - Mention thread/warp/block mapping to shared memory vs. registers.
  - id: roofline_model
    skill_id: systems.memory_bandwidth
    required: true
    title: Arithmetic intensity & roofline bound
    criteria:
      - Define arithmetic intensity = FLOPs / Bytes moved from HBM.
      - Classify GEMM (compute-bound for large matrices) vs. elementwise/LayerNorm/decode attention (memory-bandwidth bound).
  - id: coalescing_occupancy
    skill_id: systems.gpu_architecture
    required: false
    title: Coalesced memory access & bank conflicts
    criteria:
      - Explain warp-coalesced HBM transactions and shared-memory bank conflicts (or kernel fusion to eliminate intermediate HBM round-trips).
follow_up_prompts:
  - Compare HBM, L2, shared memory (SRAM), and registers in terms of scope, capacity, and bandwidth/latency.
  - Using the Roofline model, explain why fusing LayerNorm + residual + bias speeds up training even though FLOPs stay identical.
  - What is coalesced global memory access within a 32-thread warp, and what causes a shared-memory bank conflict?
  - Why is batch_size=1 matrix-vector multiply dramatically slower in achieved TFLOPS than large-batch GEMM on the same GPU?
hints:
  - tier: outline
    content: |-
      **Outline dimensions** *(topic labels only)*:
      - Memory tiers (scope, capacity, speed)
      - Warp access patterns
      - Arithmetic intensity & roofline
      - Kernel fusion impact
  - tier: intuition
    content: On an A100/H100, peak compute grows much faster than HBM bandwidth. If an operator performs only a few FLOPs per byte loaded, the tensor cores sit idle waiting for memory.
---

# GPU / CUDA Memory Hierarchy & Roofline Analysis

Explain the **CUDA memory hierarchy**, **arithmetic intensity**, and how **kernel fusion** moves operators closer to the hardware roofline.

### Key Concepts to Cover
- Registers → Shared Memory / L1 (SRAM) → L2 → HBM (Global Memory)
- Warp execution & coalesced memory transactions
- Arithmetic intensity (`FLOPs / byte`) and Roofline ridge point
- Kernel fusion & avoiding intermediate HBM round-trips
