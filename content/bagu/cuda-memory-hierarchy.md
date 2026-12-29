---
card_id: bagu.cuda_memory_hierarchy
slug: cuda-memory-hierarchy
type: bagu
title: GPU / CUDA Memory Hierarchy & Roofline Analysis
domain: systems
difficulty: medium
tags: [cuda, gpu, hbm, sram, roofline, arithmetic-intensity]
content_revision: 2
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
reference_answer:
  intuition: >-
    Modern GPUs have massively more compute than memory bandwidth. Thinking of a
    kernel as a data-movement pipeline across four tiers (Registers -> Shared
    Memory/L1 -> L2 -> HBM) lets you tell immediately via the Roofline model
    whether optimization should focus on FLOPs or on eliminating HBM round-trips.
  diagram_format: ascii
  diagram: |
    Capacity (small -> large)          Bandwidth (fast -> slow)
    +--------------------------------------+
    | Registers      (~256 KB / SM, thread)|  highest (~tens of TB/s, ~1 cycle)
    | Shared Mem/L1  (~100-228 KB/SM, blk) |  very high (~10s TB/s, ~20-30 cyc)
    | L2 Cache       (~40-50 MB, GPU-wide) |  high (~5-12 TB/s, ~200 cyc)
    | HBM / Global   (~40-80+ GB, off-chip)|  lowest (~2-3.35 TB/s, ~400+ cyc)
    +--------------------------------------+

    Roofline:
      TFLOPS
        ^              __________________  Peak Compute (ridge = Peak FLOP/s / HBM BW)
        |             /   compute-bound    (e.g. large GEMM, prefill)
        |            /
        |  memory-  /
        |  bound   /  (elementwise, LayerNorm, batch=1 GEMV, decode attn)
        +---------------------------------> Arithmetic Intensity (FLOPs / Byte)
  spoken_script:
    conclusion: >-
      GPU performance is governed by the interplay between the four-tier memory
      hierarchy and an operator's arithmetic intensity; most non-GEMM LLM kernels
      are memory-bandwidth-bound, so kernel fusion and coalesced access yield far
      bigger speedups than saving FLOPs.
    mechanism: >-
      On an SM, private registers sit closest to threads, Shared Memory / L1 SRAM
      is shared across threads inside one thread block for explicit tiling, L2 is
      shared GPU-wide, and HBM holds tensors off-chip. The Roofline ridge point is
      peak FLOP/s divided by HBM bandwidth (e.g. A100 FP16 Tensor Core ~312 TFLOPS /
      2 TB/s ~= 156 FLOPs/byte). Arithmetic intensity is FLOPs / HBM bytes moved.
      A large GEMM reuses operands in SRAM/registers and easily clears 156
      FLOPs/byte (compute-bound). By contrast, fusing bias + residual + LayerNorm
      keeps identical FLOPs, yet without fusion each op writes and re-reads the full
      activation tensor to HBM (intensity ~1-2 FLOPs/byte), starving Tensor Cores.
      At warp granularity (32 threads), global loads should be contiguous/aligned so
      the memory controller coalesces them into minimal cache-line transactions, and
      shared memory accesses should avoid multiple threads hitting different rows in
      the same bank (bank conflicts).
    tradeoffs: >-
      Keeping data in registers/shared memory boosts reuse, but excessive register
      or SRAM usage per block lowers occupancy (fewer concurrent warps to hide HBM
      latency). Hand-tuned CUDA/Triton fusion gives huge wins on memory-bound
      epilogues and reductions, yet increases engineering complexity and compilation
      time compared to PyTorch eager ops — and won't help operators already sitting
      on the compute roof.
  pitfalls:
    - pitfall: Assuming faster kernels always execute fewer FLOPs.
      better: On the memory-bound slope of the Roofline, eliminating HBM reads/writes via fusion speeds up execution even when FLOPs are unchanged.
    - pitfall: Treating L1/Shared Memory as a single GPU-wide pool accessible across blocks.
      better: Shared memory is scoped strictly per SM / thread block; only L2 and HBM are visible across the whole GPU.
    - pitfall: Confusing coalescing (HBM/warp) with bank conflicts (shared memory/warp).
      better: Coalescing merges contiguous global addresses across 32 threads into fewer cache-line transactions; bank conflicts serialize accesses to the same shared-memory bank with different addresses.
---

# GPU / CUDA Memory Hierarchy & Roofline Analysis

Explain the **CUDA memory hierarchy**, **arithmetic intensity**, and how **kernel fusion** moves operators closer to the hardware roofline.

### Key Concepts to Cover
- Registers → Shared Memory / L1 (SRAM) → L2 → HBM (Global Memory)
- Warp execution & coalesced memory transactions
- Arithmetic intensity (`FLOPs / byte`) and Roofline ridge point
- Kernel fusion & avoiding intermediate HBM round-trips
