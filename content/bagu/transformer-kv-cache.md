---
card_id: bagu.transformer_kv_cache
slug: transformer-kv-cache
type: bagu
title: Transformer KV Cache, GQA & PagedAttention
domain: inference
difficulty: medium
tags: [kv-cache, gqa, mqa, paged-attention, llm-serving]
content_revision: 1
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
---

# Transformer KV Cache, GQA & PagedAttention

Explain how **KV Caching** accelerates autoregressive Transformer inference, how to calculate its memory footprint, why **GQA** / **MQA** are widely adopted, and how **PagedAttention** manages KV memory under dynamic batching.

### Key Concepts to Cover
- Prefill (compute-bound) vs. Decode (memory-bandwidth-bound)
- Exact KV cache sizing formula & bytes per element
- MHA vs. GQA vs. MQA
- Contiguous allocation waste vs. paged KV block tables & prefix caching
