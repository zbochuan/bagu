---
card_id: bagu.transformer_kv_cache
slug: transformer-kv-cache
type: bagu
title: Transformer KV Cache, GQA & PagedAttention
domain: inference
difficulty: medium
tags: [kv-cache, gqa, mqa, paged-attention, llm-serving]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - inference.kv_cache
  - systems.memory_bandwidth
task_key: bagu.transformer_kv_cache
time_budget_min: 12
cheatsheet_refs:
  - cheatsheets/transformer-math-shapes.md
rubric:
  - id: prefill_vs_decode
    skill_id: inference.kv_cache
    required: true
    title: Prefill vs. decode bottleneck distinction
    criteria:
      - Distinguish compute-bound prefill (parallel over prompt tokens) from memory-bandwidth-bound autoregressive decode (one token per step).
      - Explain why KV caching avoids recomputing past K/V projections.
  - id: memory_formula
    skill_id: inference.kv_cache
    required: true
    title: Exact KV cache memory accounting
    criteria:
      - State the memory formula 2 * L * B * S * n_kv * d_h * bytes_per_elem.
      - Explain how GQA/MQA reduces n_kv to shrink cache size and HBM bandwidth.
  - id: paged_attention
    skill_id: systems.memory_bandwidth
    required: false
    title: Fragmentation and PagedAttention
    criteria:
      - Describe how contiguous pre-allocation causes internal/external fragmentation and how fixed-size KV blocks plus block tables enable prefix sharing.
follow_up_prompts:
  - Why is autoregressive decoding typically memory-bandwidth bound rather than compute bound on modern GPUs?
  - Write down the exact KV cache memory formula and estimate memory for a 32-layer, B=8, S=8192, n_kv=8, d_h=128 model in FP16.
  - How does Grouped-Query Attention (GQA) trade off quality against KV cache size and latency?
  - What memory fragmentation problem does PagedAttention solve, and how does it support shared system prompts?
hints:
  - tier: outline
    content: |-
      **Outline dimensions** *(topic labels only)*:
      - Serving phases & hardware bottlenecks
      - Cache memory footprint factors
      - Attention head-sharing variants
      - Memory allocation & sharing strategy
  - tier: intuition
    content: Think of prefill as processing a whole matrix at once (high arithmetic intensity) and decode as matrix-vector multiplication while reading gigabytes of weights and past K/V from HBM.
  - tier: key_api
    content: KV bytes = 2 * L * B * S * n_kv * d_h * bytes.
reference_answer:
  intuition: >-
    During autoregressive generation, every new token attends to all prior tokens.
    Without caching, you re-project past K/V from scratch on every step; caching
    turns decode into reading past K/V once per token. That immediately shifts
    the bottleneck from compute to HBM bandwidth and VRAM capacity.
  diagram_format: ascii
  diagram: |
    Prefill (S tokens in parallel)     Decode (1 token/step, memory-bound)
    [t1..tS] -> GEMM -> write KV  ==>  [t_{S+1}] -> q * [K_1..K_S | K_new]
               (compute-bound)                      read weights + full KV from HBM

    MHA (n_kv = n_q)  |  GQA (1 < n_kv < n_q)  |  MQA (n_kv = 1)
    [Q1][Q2][Q3][Q4]  |  [Q1 Q2]   [Q3 Q4]     |  [Q1 Q2 Q3 Q4]
     |   |   |   |    |    \ /       \ /       |     \  |  |  /
    [K1][K2][K3][K4]  |   [K1]      [K2]       |        [K1]

    PagedAttention (logical -> physical non-contiguous blocks):
      Seq A: [blk 0] [blk 1] -> Block Table -> { 0 -> #7, 1 -> #2 }
      Seq B: [blk 0] [blk 1] -> Block Table -> { 0 -> #7 (shared prefix), 1 -> #5 }
  spoken_script:
    conclusion: >-
      KV cache removes redundant K/V projections during autoregressive decode, but
      because decode processes one token per step while streaming model weights and
      the full KV cache from HBM, serving throughput is bounded by KV memory
      capacity and bandwidth — which GQA and PagedAttention directly attack.
    mechanism: >-
      Prefill multiplies all prompt tokens at once (large GEMMs, high arithmetic
      intensity, compute-bound). Decode generates one token per step, turning
      attention and linear layers into matrix-vector ops (GEMV) that load gigabytes
      of weights and historical K/V for very few FLOPs, making decode
      memory-bandwidth-bound. The exact KV cache footprint is
      2 * L * B * S * n_kv * d_h * bytes_per_elem (factor 2 for K and V). For
      example, a 32-layer model in FP16 (2B) with n_kv=8, d_h=128, B=8, S=8192
      needs 2 * 32 * 8 * 8192 * 8 * 128 * 2 = 8.6 GB (8 GiB) purely for KV cache.
      GQA shares one K/V head across a group of Q heads, shrinking n_kv (e.g. 4x-8x)
      with minimal quality loss compared to MQA's single shared K/V head.
    tradeoffs: >-
      Even with GQA, pre-allocating a contiguous max_seq_len KV buffer per request
      causes severe internal fragmentation (reserved unused tail) and external
      fragmentation across variable-length requests. PagedAttention manages KV in
      fixed-size physical blocks (e.g. 16 tokens) mapped via per-sequence block
      tables — just like OS virtual memory — cutting waste to under 4% and enabling
      copy-on-write prefix caching for shared system prompts. The trade-off is a
      small block-table indirection overhead in the attention kernel and extra care
      around block eviction/scheduling under heavy preemption.
  pitfalls:
    - pitfall: Saying KV cache reduces attention FLOPs during decode or speeds up prefill.
      better: Prefill still computes the whole prompt and only writes KV; KV cache avoids recomputing past K/V projections during decode, where memory bandwidth dominates.
    - pitfall: Forgetting the factor of 2 (for K and V) or using hidden_dim instead of n_kv * d_h in GQA models.
      better: Always use 2 * L * B * S * n_kv * d_h * bytes_per_elem — GQA shrinks n_kv independently of n_q.
    - pitfall: Describing PagedAttention as a compression algorithm that changes attention math.
      better: PagedAttention is a lossless memory management scheme using non-contiguous fixed-size KV blocks and block tables.
---

# Transformer KV Cache, GQA & PagedAttention

Explain how **KV Caching** accelerates autoregressive Transformer inference, how to calculate its memory footprint, why **GQA** / **MQA** are widely adopted, and how **PagedAttention** manages KV memory under dynamic batching.

### Key Concepts to Cover
- Prefill (compute-bound) vs. Decode (memory-bandwidth-bound)
- Exact KV cache sizing formula & bytes per element
- MHA vs. GQA vs. MQA
- Contiguous allocation waste vs. paged KV block tables & prefix caching
