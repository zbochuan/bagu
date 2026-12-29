---
card_id: bagu.lora_qlora
slug: lora-qlora
type: bagu
title: LoRA, QLoRA & Parameter-Efficient Fine-Tuning
domain: training
difficulty: medium
tags: [lora, qlora, peft, quantization, nf4, fine-tuning]
content_revision: 1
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
---

# LoRA, QLoRA & Parameter-Efficient Fine-Tuning

Explain the mathematical formulation, initialization, memory savings, and inference behavior of **LoRA** and **QLoRA**.

### Key Concepts to Cover
- Low-rank adaptation `W_0 + (alpha/r) * B A` and initialization
- Adam optimizer state memory reduction
- Weight merging & multi-adapter serving trade-offs
- QLoRA: NF4 quantization, double quantization, paged optimizers, BF16 compute
