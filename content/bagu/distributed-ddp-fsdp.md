---
card_id: bagu.distributed_ddp_fsdp
slug: distributed-ddp-fsdp
type: bagu
title: Distributed Training — DDP vs. ZeRO / FSDP
domain: systems
difficulty: hard
tags: [ddp, fsdp, zero, distributed-training, allreduce, allgather]
content_revision: 2
rubric_revision: 1
source: seed
skill_ids:
  - systems.distributed_training
  - systems.memory_bandwidth
task_key: bagu.distributed_ddp_fsdp
time_budget_min: 15
rubric:
  - id: ddp_allreduce
    skill_id: systems.distributed_training
    required: true
    title: DDP replication and gradient AllReduce
    criteria:
      - Explain that DDP replicates parameters, gradients, and optimizer states on every GPU and synchronizes gradients with AllReduce (often bucketed and overlapped with backward).
  - id: zero_fsdp_stages
    skill_id: systems.distributed_training
    required: true
    title: ZeRO-1 / ZeRO-2 / ZeRO-3 (FSDP) sharding
    criteria:
      - Correctly distinguish sharding optimizer states (ZeRO-1), plus gradients (ZeRO-2), plus model parameters (ZeRO-3 / FSDP).
      - "Identify FSDP collectives: AllGather parameters before forward/backward of each unit and ReduceScatter gradients afterward."
  - id: mixed_precision_memory
    skill_id: systems.memory_bandwidth
    required: false
    title: Mixed-precision training memory rule of thumb
    criteria:
      - "Break down AdamW mixed-precision memory (~16 bytes/param: 2B params + 2B grads + 4B master weights + 4B m + 4B v) and how sharding divides those terms by N."
follow_up_prompts:
  - Roughly how many bytes per parameter does standard BF16 mixed-precision AdamW consume in DDP? Break down every component.
  - Trace the exact collective communication ops (AllGather, ReduceScatter) during one FSDP forward+backward step.
  - Compare ZeRO-1, ZeRO-2, and ZeRO-3 in memory savings vs. communication volume.
  - When would you combine FSDP with Tensor Parallelism (TP) instead of using FSDP alone?
hints:
  - tier: outline
    content: |-
      **Outline dimensions** *(topic labels only)*:
      - Training memory breakdown
      - Gradient synchronization in DDP
      - Sharding stages (parameters, gradients, optimizer states)
      - Collective communication & scaling trade-offs
  - tier: intuition
    content: Think of AllReduce as ReduceScatter followed by AllGather. ZeRO/FSDP splits those halves across the forward and backward pass so each GPU only holds its 1/N shard at rest.
reference_answer:
  intuition: >-
    DDP keeps a full copy of model states (params, grads, optimizer) on every GPU
    and only averages gradients. ZeRO/FSDP recognizes that AllReduce is literally
    ReduceScatter + AllGather: by keeping only a 1/N shard of optimizer states,
    gradients, and parameters on each GPU at rest, memory scales down linearly
    with world size N.
  diagram_format: ascii
  diagram: |
    Mixed-Precision AdamW Memory per param (16 bytes/param rule of thumb):
      Params (BF16): 2B  |  Grads (BF16): 2B  |  FP32 Master: 4B  |  m: 4B  |  v: 4B

    Sharding across N GPUs (at rest):
      DDP    : [P][G][Opt]  replicated on every GPU   -> 16 bytes/param
      ZeRO-1 : [P][G][Opt/N]  (shard optimizer)       -> 4 + 12/N
      ZeRO-2 : [P][G/N][Opt/N] (+ shard grads)        -> 2 + 14/N
      ZeRO-3 / FSDP: [P/N][G/N][Opt/N] (+ params)     -> 16/N bytes/param

    FSDP per-layer step:
      Fwd: AllGather(P/N -> P) -> compute -> free P (keep P/N)
      Bwd: AllGather(P/N -> P) -> compute -> ReduceScatter(G -> G/N) -> free P
      Opt: update local 1/N shard in place (zero extra comm)
  spoken_script:
    conclusion: >-
      DDP maximizes simplicity by replicating all 16 bytes/param of mixed-precision
      AdamW state and overlapping bucketed gradient AllReduce with backward, while
      ZeRO/FSDP progressively shards optimizer, gradient, and parameter states across
      N GPUs by splitting AllReduce into AllGather and ReduceScatter.
    mechanism: >-
      Under standard BF16/FP16 mixed-precision AdamW, each parameter takes roughly
      16 bytes: 2B BF16 weights, 2B BF16 gradients, plus 12B of FP32 optimizer
      state (4B master weights + 4B first moment m + 4B second moment v). For a 7B
      model, static state alone is ~112 GB before activations. DDP replicates all
      16 bytes/param on every GPU and runs bucketed AllReduce (2x param bytes per
      step in ring AllReduce) overlapped with the backward pass. ZeRO-1 shards
      optimizer states (4 + 12/N bytes/param) with identical communication volume.
      ZeRO-2 also shards gradients via ReduceScatter instead of AllReduce
      (2 + 14/N). ZeRO-3 / FSDP shards parameters too (16/N bytes/param), gathering
      full parameters on demand via AllGather before each layer's forward and
      backward, freeing unsharded copies immediately afterward, and running
      ReduceScatter on gradients — increasing total communication from ~2x to ~3x
      parameter size (extra AllGather in backward unless kept cached).
    tradeoffs: >-
      ZeRO-1/2 are nearly free in communication overhead and are the first choice
      whenever model parameters fit comfortably in VRAM. FSDP/ZeRO-3 unlocks huge
      models at the cost of extra AllGather traffic and per-layer synchronization
      latency, so it shines on high-bandwidth interconnects (NVLink/InfiniBand) and
      when activations don't dominate memory. For very large models across nodes,
      3D parallelism pairs Tensor Parallelism (high-frequency AllReduce) inside a
      single NVLink node with FSDP/DP across nodes and Pipeline Parallelism when
      needed.
  pitfalls:
    - pitfall: Saying a 7B BF16 model only needs 14 GB to train with AdamW.
      better: 14 GB is weights alone; mixed-precision AdamW adds grads, FP32 master weights, and m/v (~16 bytes/param = ~112 GB before activations).
    - pitfall: Claiming FSDP uses strictly less total communication than DDP.
      better: DDP/ZeRO-1/ZeRO-2 move ~2x param volume (AllReduce); ZeRO-3/FSDP adds an extra AllGather in backward (~3x) unless parameters are pinned/cached.
    - pitfall: Forgetting to mention why TP stays intra-node while FSDP goes inter-node.
      better: TP synchronizes activations multiple times per layer (very latency-sensitive, requires NVLink), while FSDP prefetches and overlaps layer-level collectives.
---

# Distributed Training — DDP vs. ZeRO / FSDP

Compare **DistributedDataParallel (DDP)** and **Fully Sharded Data Parallel (FSDP / ZeRO)** in memory footprint, collective communication, and scaling trade-offs.

### Key Concepts to Cover
- 16 bytes/param mixed-precision AdamW memory accounting
- DDP gradient bucketing & AllReduce overlap
- ZeRO-1 / ZeRO-2 / ZeRO-3 sharding boundaries
- FSDP AllGather + ReduceScatter collectives & intra-node vs. inter-node bandwidth
