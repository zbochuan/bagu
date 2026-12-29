---
card_id: bagu.rag_retrieval_rerank
slug: rag-retrieval-rerank
type: bagu
title: Production RAG — Hybrid Retrieval, Reranking & Evaluation
domain: rag
difficulty: medium
tags: [rag, bm25, embeddings, rrf, reranker, evaluation]
content_revision: 1
rubric_revision: 1
source: seed
skill_ids:
  - rag.retrieval_pipeline
  - evaluation.metrics
task_key: bagu.rag_retrieval_rerank
time_budget_min: 12
rubric:
  - id: hybrid_fusion
    skill_id: rag.retrieval_pipeline
    required: true
    title: Dense + sparse hybrid retrieval and fusion
    criteria:
      - Explain why dense embeddings miss exact identifiers/acronyms while BM25 catches lexical matches.
      - "Describe merging ranked lists via Reciprocal Rank Fusion (RRF: sum 1 / (k + rank)) rather than naive raw score addition."
  - id: bi_vs_cross_encoder
    skill_id: rag.retrieval_pipeline
    required: true
    title: Bi-encoder vs. cross-encoder reranking
    criteria:
      - Contrast fast offline-indexed bi-encoders (recall stage) with slower joint-attention cross-encoders (precision reranking over top-K).
  - id: rag_eval
    skill_id: evaluation.metrics
    required: false
    title: Decoupled retrieval and generation evaluation
    criteria:
      - Separate retrieval metrics (Recall@K, MRR, NDCG) from generation checks (faithfulness/groundedness, answer relevance).
follow_up_prompts:
  - Why do we use Reciprocal Rank Fusion (RRF) instead of simply summing BM25 and cosine similarity scores?
  - Why can't you run a cross-encoder over the entire 10M-document corpus directly?
  - A RAG system hallucinates the wrong API version. How do you isolate whether it's a chunking/retrieval failure or a generator failure?
  - Name two chunking trade-offs and explain how metadata filtering or parent-document retrieval helps.
hints:
  - tier: outline
    content: |-
      **Outline dimensions** *(topic labels only)*:
      - Indexing & document chunking
      - Hybrid candidate generation & score fusion
      - Two-stage ranking trade-offs
      - Separate retrieval vs. generation evaluation
  - tier: intuition
    content: "Think in two funnels: fast high-recall candidate generation (BM25 + vector ANN) followed by high-precision cross-encoder reranking on the top 50–100 candidates."
---

# Production RAG — Hybrid Retrieval, Reranking & Evaluation

Design a production-grade **Retrieval-Augmented Generation (RAG)** pipeline covering indexing, hybrid retrieval, reranking, and failure diagnosis.

### Key Concepts to Cover
- Chunking strategies & metadata filtering
- Dense embeddings vs. sparse BM25 & Reciprocal Rank Fusion (RRF)
- Two-stage retrieval: Bi-encoder recall vs. Cross-encoder rerank
- Separate evaluation of Retrieval (`Recall@K`, `MRR`, `NDCG`) vs. Generation (`faithfulness`, `citation accuracy`)
