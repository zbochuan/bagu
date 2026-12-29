---
card_id: bagu.rag_retrieval_rerank
slug: rag-retrieval-rerank
type: bagu
title: Production RAG — Hybrid Retrieval, Reranking & Evaluation
domain: rag
difficulty: medium
tags: [rag, bm25, embeddings, rrf, reranker, evaluation]
content_revision: 2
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
reference_answer:
  intuition: >-
    No single retriever handles both semantic paraphrase and exact IDs/acronyms,
    and a cross-encoder is too slow to scan millions of chunks. Production RAG
    uses a two-stage funnel: parallel dense + sparse recall merged with RRF, then
    a joint-attention cross-encoder reranking only the top 50-100 candidates.
  diagram_format: ascii
  diagram: |
    Offline Index: Docs -> Chunk (+overlap/metadata) -> [BM25 Inverted Index]
                                                     -> [Bi-Encoder -> Vector ANN]

    Online Query Funnel:
                      +--> BM25 Sparse Recall (exact terms, top 100) --+
      User Query -----+                                                +--> RRF Fusion
                      +--> Bi-Encoder Dense ANN (semantic, top 100) ---+    (top 50-100)
                                                                                |
                                        LLM Generation <--- Context <--- Cross-Encoder
                                        (faithfulness)      (top 5-10)   (joint attention)
  spoken_script:
    conclusion: >-
      A production RAG pipeline separates fast high-recall candidate generation
      (hybrid BM25 + dense bi-encoder fused via RRF) from high-precision reranking
      (cross-encoder on top-K), and decouples retrieval evaluation from generation
      evaluation so failures are diagnosable.
    mechanism: >-
      Dense bi-encoders encode query and chunk independently so documents can be
      pre-indexed in ANN (HNSW/IVF) for millisecond recall over millions of chunks,
      excelling at paraphrases — yet they often miss exact error codes, SKUs, or
      version strings. Sparse BM25 excels at exact lexical matches. Merging the two
      lists by adding raw scores fails because BM25 scores are unbounded while
      cosine similarities sit in [-1, 1]; Reciprocal Rank Fusion (RRF) avoids
      fragile calibration using sum(1 / (k + rank)) (typically k=60). Next, a
      cross-encoder feeds [query; chunk] together through full cross-attention for
      far stronger relevance judgment, applied only to the top 50-100 fused
      candidates to return the best 5-10 chunks for the LLM context.
    tradeoffs: >-
      Small chunks sharpen retrieval precision but lose surrounding context, while
      large chunks dilute embedding similarity and bloat prompt tokens; parent-
      document retrieval (index small child chunks, return parent window) plus
      metadata filtering resolves much of that tension. Adding a cross-encoder
      improves NDCG/MRR substantially at the cost of ~50-200ms extra latency per
      request. For evaluation, always isolate Retrieval metrics (Recall@K, MRR,
      NDCG) from Generation metrics (faithfulness/groundedness, citation accuracy,
      answer relevance): if the right chunk is absent from top-K, tuning the LLM
      prompt won't fix a retrieval/chunking bug.
  pitfalls:
    - pitfall: Summing raw BM25 and cosine similarity scores with fixed weights.
      better: Those score distributions have incompatible scales; use RRF (sum 1 / (k + rank)) or careful per-query score normalization.
    - pitfall: Using a cross-encoder over the full corpus instead of a bi-encoder.
      better: Cross-encoders cannot pre-index document vectors independently, so latency scales linearly with corpus size; reserve them for reranking top 50-100.
    - pitfall: Blaming LLM hallucination for wrong answers without checking Recall@K first.
      better: Decouple diagnostics — check whether ground-truth evidence landed in top-K before tuning generation prompts or switching models.
---

# Production RAG — Hybrid Retrieval, Reranking & Evaluation

Design a production-grade **Retrieval-Augmented Generation (RAG)** pipeline covering indexing, hybrid retrieval, reranking, and failure diagnosis.

### Key Concepts to Cover
- Chunking strategies & metadata filtering
- Dense embeddings vs. sparse BM25 & Reciprocal Rank Fusion (RRF)
- Two-stage retrieval: Bi-encoder recall vs. Cross-encoder rerank
- Separate evaluation of Retrieval (`Recall@K`, `MRR`, `NDCG`) vs. Generation (`faithfulness`, `citation accuracy`)
