---
card_id: bagu.lora_qlora
slug: lora-qlora
type: bagu
title: LoRA, QLoRA & Parameter-Efficient Fine-Tuning
domain: training
difficulty: medium
tags: [lora, qlora, peft, quantization, nf4, fine-tuning]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - training.peft_lora
  - inference.quantization
task_key: bagu.lora_qlora
time_budget_min: 12
rubric:
  - id: low_rank_decomp
    skill_id: training.peft_lora
    required: true
    title: Low-rank update and zero-init
    criteria:
      - Write W' = W_0 + (alpha / r) * B A where A is (r, d_in) and B is (d_out, r) with r << min(d_in, d_out).
      - Explain why one matrix (typically B) is initialized to zero so training starts from the exact pretrained function.
      - Note that B A can be merged into W_0 for zero extra inference latency.
  - id: qlora_mechanics
    skill_id: inference.quantization
    required: true
    title: QLoRA NF4, double quantization, and compute dtype
    criteria:
      - Explain freezing W_0 in 4-bit NormalFloat (NF4) while dequantizing to BF16/FP16 on the fly for matmuls and keeping LoRA adapters in higher precision.
      - Mention double quantization (quantizing quantization constants) and paged optimizers.
  - id: rank_target_modules
    skill_id: training.peft_lora
    required: false
    title: Adapter placement & memory savings
    criteria:
      - Explain why optimizer states (Adam m, v) drop dramatically when only A and B are trainable, and why applying LoRA to all linear layers (QKV, O, MLP) often outperforms Q/V only.
follow_up_prompts:
  - Why is B initialized to zero and A to random Gaussian (instead of both zero or both random)?
  - Does LoRA add inference latency after fine-tuning? Explain merging and the multi-tenant serving caveat.
  - What are the three key innovations in QLoRA that allow fine-tuning a 65B model on a single 48GB GPU?
  - Why does LoRA save VRAM primarily via optimizer states rather than just weight storage?
hints:
  - tier: outline
    content: |-
      **Outline dimensions** *(topic labels only)*:
      - Update parameterization & initialization
      - Training memory savings breakdown
      - Inference & multi-adapter serving trade-offs
      - Quantized base-weight training components
  - tier: intuition
    content: If both A and B were zero, gradients with respect to both would be zero forever; initializing only one to zero gives ΔW = 0 at step 0 while keeping gradients flowing into the zero-initialized matrix.
reference_answer:
  intuition: >-
    Full fine-tuning burns VRAM mostly on gradients and Adam optimizer states for
    every parameter. LoRA freezes the base weights and injects a tiny low-rank
    bypass (B * A) where trainable params drop by 100x+, and QLoRA additionally
    squeezes the frozen base weights into 4-bit NormalFloat so a 65B model fits on
    a single 48 GB GPU.
  diagram_format: ascii
  diagram: |
    LoRA Forward (single-tenant merge => zero latency overhead):
              x (d_in)
             /        \
      W_0 (frozen)    A (r x d_in, Gaussian init)
      [NF4 in QLoRA   |
       dequant->BF16] B (d_out x r, zero init)  * (alpha / r)
             \        /
              +------+---> h = W_0 x + (alpha / r) B A x

    QLoRA 3 Key Innovations:
      1. NF4 (4-bit NormalFloat)   -> info-theoretically optimal for N(0, sigma) weights
      2. Double Quantization       -> quantize FP32 scaling constants to save ~0.37 bits/param
      3. Paged Optimizers          -> spill Adam state spikes to CPU RAM via CUDA unified mem
  spoken_script:
    conclusion: >-
      LoRA cuts fine-tuning VRAM primarily by freezing W_0 so Adam states only cover
      a tiny low-rank delta (alpha/r) * B A, merges cleanly into W_0 for zero
      inference overhead, and QLoRA extends this to very large models by storing
      W_0 in 4-bit NF4 with on-the-fly BF16 dequantization.
    mechanism: >-
      For a pretrained weight matrix W_0 of shape (d_out, d_in), LoRA parameterizes
      the update as W' = W_0 + (alpha / r) * B A, where A is (r, d_in) initialized
      from random Gaussian/Kaiming and B is (d_out, r) initialized to zero, with
      r << min(d_in, d_out). Zero-initializing B guarantees delta-W = 0 at step 0
      so training starts cleanly from the pretrained checkpoint, while A being
      nonzero lets gradients immediately flow into B. Because W_0 is frozen, AdamW
      master weights, m, and v (12 bytes/param in full FT) are allocated only for
      A and B (typically <1% of parameters). QLoRA keeps W_0 frozen in 4-bit NF4
      (quantiles matching normally distributed weights), dequantizes blocks to
      BF16/FP16 on the fly for matmuls while keeping LoRA adapters in BF16/FP32,
      adds double quantization for the scaling constants (~0.37 bits/param saved),
      and uses paged optimizers to offload activation-spike memory to CPU RAM.
    tradeoffs: >-
      After training, merging W' = W_0 + (alpha/r)BA incurs zero extra inference
      latency for a single model. However, in multi-tenant serving with hundreds of
      adapters sharing one base model, merging would duplicate W_0, so engines like
      Punica/S-LoRA keep adapters separate and batch LoRA matmuls at a small latency
      cost. Applying LoRA to all linear layers (Q, K, V, O, MLP) usually matches
      full FT much better than Q/V alone at moderate rank r. QLoRA saves massive
      VRAM but runs slower per step because of repeated 4-bit-to-BF16 dequantization.
  pitfalls:
    - pitfall: Initializing both A and B to zero (or both to random noise).
      better: Both zero kills gradients (saddle point forever); both random breaks step-0 preservation of W_0. Zero-init B and Gaussian-init A.
    - pitfall: Saying LoRA eliminates VRAM usage mainly by shrinking forward weights.
      better: Frozen W_0 is still stored in memory; LoRA primarily eliminates gradients and FP32 Adam optimizer states (m, v, master weights) on W_0.
    - pitfall: Saying LoRA computes everything in 4-bit integer math in QLoRA.
      better: NF4 is the storage format; matmuls dequantize W_0 to BF16/FP16 on the fly and keep trainable adapters in higher precision.
---

# LoRA, QLoRA & Parameter-Efficient Fine-Tuning

Explain the mathematical formulation, initialization, memory savings, and inference behavior of **LoRA** and **QLoRA**.

### Key Concepts to Cover
- Low-rank adaptation `W_0 + (alpha/r) * B A` and initialization
- Adam optimizer state memory reduction
- Weight merging & multi-adapter serving trade-offs
- QLoRA: NF4 quantization, double quantization, paged optimizers, BF16 compute
