import type { EvaluatorRequest, ExaminerTurnRequest } from "@/core/contracts/llm";

const SAMPLE_RUBRIC = [
  {
    id: "scaling",
    skill_id: "attention.scaling",
    required: true,
    title: "Variance scaling",
    description: "Explain sqrt(d_k) scaling.",
    criteria: [
      "Explain how dot-product variance grows with head dimension.",
      "Relate scaling to softmax saturation.",
    ],
  },
  {
    id: "mask",
    skill_id: "tensor.mask_broadcast",
    required: true,
    title: "Mask broadcasting",
    description: "Align mask with key axis.",
    criteria: ["Align padding mask across heads and queries."],
  },
];

export function makeExaminerRequest(
  overrides: Partial<ExaminerTurnRequest> = {},
): ExaminerTurnRequest {
  return {
    sessionId: "sess-1",
    stage: "CODING",
    strictness: "standard",
    cardTitle: "Scaled Dot-Product Attention",
    promptMarkdown: "Implement attention(q, k, v, mask=None).",
    rubricSummary: SAMPLE_RUBRIC,
    draftCode: "def attention(q, k, v, mask=None):\n    pass",
    latestRunSummary: "WA on mask shape test",
    recentMessages: [
      { role: "examiner", content: "EARLIER_HISTORY_MARKER_123" },
      { role: "user", content: "I forgot unsqueeze" },
    ],
    confirmedGapSummaries: ["GAP_HISTORY_MARKER_456"],
    probeCountSoFar: 0,
    ...overrides,
  };
}

export function makeEvaluatorRequest(
  overrides: Partial<EvaluatorRequest> = {},
): EvaluatorRequest {
  return {
    sessionId: "sess-1",
    cardId: "attention.self",
    rubricRevision: 1,
    rubric: SAMPLE_RUBRIC,
    promptMarkdown: "Implement attention(q, k, v, mask=None).",
    draftCode: "scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k)",
    transcript: [
      {
        observationId: "obs-msg-1",
        role: "user",
        content: "Variance grows with d_k and saturates softmax.",
      },
    ],
    assistanceTimeline: [
      {
        observationId: "obs-run-1",
        eventType: "code_run",
        detail: "AC (4/4 fixtures passed)",
      },
    ],
    testResultSummary: "AC (4/4 fixtures passed)",
    validEvidenceIds: ["obs-msg-1", "obs-run-1"],
    solutionExposed: false,
    ...overrides,
  };
}
