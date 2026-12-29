---
card_id: bagu.distributed_ddp_fsdp
slug: distributed-ddp-fsdp
type: bagu
title: Distributed Training — DDP vs. ZeRO / FSDP
domain: systems
difficulty: hard
tags: [ddp, fsdp, zero, distributed-training, allreduce, allgather]
content_revision: 1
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
---

# Distributed Training — DDP vs. ZeRO / FSDP

Compare **DistributedDataParallel (DDP)** and **Fully Sharded Data Parallel (FSDP / ZeRO)** in memory footprint, collective communication, and scaling trade-offs.

### Key Concepts to Cover
- 16 bytes/param mixed-precision AdamW memory accounting
- DDP gradient bucketing & AllReduce overlap
- ZeRO-1 / ZeRO-2 / ZeRO-3 sharding boundaries
- FSDP AllGather + ReduceScatter collectives & intra-node vs. inter-node bandwidth
