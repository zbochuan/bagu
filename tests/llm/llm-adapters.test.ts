import { afterEach, describe, expect, it, vi } from "vitest";
import type { EvaluatorRequest } from "@/core/contracts/llm";
import {
  EvaluatorAdapter,
  ExaminerAdapter,
  OutboundLlmClient,
  runEvalCheck,
} from "@/infrastructure/llm";

import { makeExaminerRequest, makeEvaluatorRequest } from "./requests";
afterEach(() => {
  vi.restoreAllMocks();
});

describe("ExaminerAdapter", () => {
  it("excludes history in cloud_minimal and includes it in cloud_full", async () => {
    const client = new OutboundLlmClient({
      endpoint: {
        kind: "openai_compatible",
        baseUrl: "https://api.openai.com",
        model: "gpt-4o-mini",
        optedIn: true,
      },
    });
    const examiner = new ExaminerAdapter(client);
    const req = makeExaminerRequest();

    const minimalPreview = examiner.previewPayload(req, {
      effectivePolicy: "cloud_minimal",
    });
    expect(minimalPreview.sanitizedPayload).not.toContain("EARLIER_HISTORY_MARKER_123");
    expect(minimalPreview.sanitizedPayload).not.toContain("GAP_HISTORY_MARKER_456");
    expect(minimalPreview.excludedSections).toContain("recent_history");
    expect(minimalPreview.excludedSections).toContain("confirmed_gap_summaries");

    const fullPreview = examiner.previewPayload(req, {
      effectivePolicy: "cloud_full",
    });
    expect(fullPreview.sanitizedPayload).toContain("EARLIER_HISTORY_MARKER_123");
    expect(fullPreview.sanitizedPayload).toContain("GAP_HISTORY_MARKER_456");
  });

  it("provides clean deterministic offline fallbacks across hints, FOLLOW_UP, Bagu, and GUIDED_REVIEW", async () => {
    const examiner = new ExaminerAdapter(new OutboundLlmClient({ endpoint: null }));

    const intuition = await examiner.respond(
      makeExaminerRequest({ requestedHintTier: "intuition" }),
      { effectivePolicy: "local_only" },
    );
    expect(intuition.isFallback).toBe(true);
    expect(intuition.hintTier).toBe("intuition");

    const keyApi = await examiner.respond(
      makeExaminerRequest({ requestedHintTier: "key_api" }),
      { effectivePolicy: "local_only" },
    );
    expect(keyApi.isFallback).toBe(true);
    expect(keyApi.hintTier).toBe("key_api");

    const pseudocode = await examiner.respond(
      makeExaminerRequest({ requestedHintTier: "pseudocode" }),
      { effectivePolicy: "local_only" },
    );
    expect(pseudocode.isFallback).toBe(true);
    expect(pseudocode.hintTier).toBe("pseudocode");

    const followUp = await examiner.respond(
      makeExaminerRequest({ stage: "FOLLOW_UP", probeCountSoFar: 0 }),
      { effectivePolicy: "local_only" },
    );
    expect(followUp.isFallback).toBe(true);
    expect(followUp.message).toContain("1/2");

    const followUpDone = await examiner.respond(
      makeExaminerRequest({ stage: "FOLLOW_UP", probeCountSoFar: 2 }),
      { effectivePolicy: "local_only" },
    );
    expect(followUpDone.suggestedAction).toBe("ready_for_debrief");

    const baguPressure = await examiner.respond(
      makeExaminerRequest({
        stage: "DRILL_DOWN",
        strictness: "pressure",
        probeCountSoFar: 1,
      }),
      { effectivePolicy: "local_only" },
    );
    expect(baguPressure.message).toContain("pressure");
    expect(baguPressure.message).toContain("2/4");

    const guided = await examiner.respond(
      makeExaminerRequest({ stage: "GUIDED_REVIEW" }),
      { effectivePolicy: "local_only" },
    );
    expect(guided.isFallback).toBe(true);
    expect(guided.suggestedAction).toBe("ready_for_debrief");
  });
});

describe("EvaluatorAdapter", () => {
  it("strictly excludes prior diagnoses and examiner verdicts from prompt payload", () => {
    const client = new OutboundLlmClient({
      endpoint: {
        kind: "local_ollama",
        baseUrl: "http://127.0.0.1:11434",
        model: "qwen2.5-coder:7b",
      },
    });
    const evaluator = new EvaluatorAdapter(client);

    // Inject forbidden fields at runtime to simulate accidental caller leakage
    const taintedRequest = {
      ...makeEvaluatorRequest(),
      priorDiagnoses: ["LEAKED_PRIOR_DIAGNOSIS_XYZ"],
      examinerVerdict: "LEAKED_EXAMINER_VERDICT_FAIL",
      weaknessProfile: ["LEAKED_WEAKNESS_PROFILE_999"],
      suggestedVerdict: "fail",
    } as unknown as EvaluatorRequest;

    const preview = evaluator.previewPayload(taintedRequest, {
      effectivePolicy: "local_only",
    });

    expect(preview.sanitizedPayload).not.toContain("LEAKED_PRIOR_DIAGNOSIS_XYZ");
    expect(preview.sanitizedPayload).not.toContain("LEAKED_EXAMINER_VERDICT_FAIL");
    expect(preview.sanitizedPayload).not.toContain("LEAKED_WEAKNESS_PROFILE_999");
    expect(preview.sanitizedPayload).toContain("obs-msg-1");
    expect(preview.sanitizedPayload).toContain("AC (4/4 fixtures passed)");
  });

  it("rejects fabricated and out-of-session evidence_ids and falls back to manual debrief", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              assessments: [
                {
                  criterion_id: "scaling",
                  skill_id: "attention.scaling",
                  verdict: "pass",
                  evidence_ids: ["obs-from-other-session"],
                  assistance_used: [],
                  confidence: 0.95,
                  rationale: "Claims strong understanding.",
                },
              ],
              interview_feedback: {
                correctness: "AC",
                independence: "Independent",
                reasoning: "Great",
                expression: "Great",
              },
              suggested_rating: "easy",
              suggested_rating_reason: "Fabricated.",
              proposed_tasks: [],
            }),
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const evaluator = new EvaluatorAdapter(
      new OutboundLlmClient({
        endpoint: {
          kind: "local_ollama",
          baseUrl: "http://127.0.0.1:11434",
          model: "qwen2.5-coder:7b",
        },
      }),
    );

    const resp = await evaluator.evaluate(makeEvaluatorRequest(), {
      effectivePolicy: "local_only",
    });

    expect(resp.model).toBe("manual-fallback");
    expect(resp.suggested_rating).toBeNull();
    expect(resp.assessments.every((a) => a.verdict === "unassessed")).toBe(true);
    expect(resp.assessments.every((a) => a.evidence_ids.length === 0)).toBe(true);
    expect(resp.interview_feedback.correctness).toContain("AC");
  });

  it("keeps skipped scaling probe unassessed while preserving coding AC", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              assessments: [
                {
                  criterion_id: "mask",
                  skill_id: "tensor.mask_broadcast",
                  verdict: "pass",
                  evidence_ids: ["obs-run-1"],
                  assistance_used: [],
                  confidence: 0.9,
                  rationale: "Mask test fixture passed.",
                },
              ],
              interview_feedback: {
                correctness: "All coding tests passed.",
                independence: "Independent.",
                reasoning: "Scaling probe skipped.",
                expression: "N/A.",
              },
              suggested_rating: null,
              suggested_rating_reason: null,
              proposed_tasks: [],
            }),
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const evaluator = new EvaluatorAdapter(
      new OutboundLlmClient({
        endpoint: {
          kind: "local_ollama",
          baseUrl: "http://127.0.0.1:11434",
          model: "qwen2.5-coder:7b",
        },
      }),
    );

    const resp = await evaluator.evaluate(
      makeEvaluatorRequest({ transcript: [] }),
      { effectivePolicy: "local_only" },
    );

    expect(resp.model).toBe("qwen2.5-coder:7b");
    const byId = new Map(resp.assessments.map((a) => [a.criterion_id, a]));
    expect(byId.get("mask")?.verdict).toBe("pass");
    expect(byId.get("scaling")?.verdict).toBe("unassessed");
    expect(byId.get("scaling")?.evidence_ids).toEqual([]);
    expect(resp.interview_feedback.correctness).toContain("AC");
  });

  it("falls back cleanly to manual debrief when endpoint is unconfigured or unreachable", async () => {
    const offlineEval = new EvaluatorAdapter(
      new OutboundLlmClient({ endpoint: null }),
    );
    const offlineResp = await offlineEval.evaluate(makeEvaluatorRequest(), {
      effectivePolicy: "local_only",
    });
    expect(offlineResp.model).toBe("manual-fallback");
    expect(offlineResp.assessments.every((a) => a.verdict === "unassessed")).toBe(
      true,
    );
    expect(offlineResp.interview_feedback.correctness).toContain("AC");

    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("ECONNREFUSED"));
    const downEval = new EvaluatorAdapter(
      new OutboundLlmClient({
        endpoint: {
          kind: "local_ollama",
          baseUrl: "http://127.0.0.1:11434",
          model: "qwen2.5-coder:7b",
        },
      }),
    );
    const downResp = await downEval.evaluate(makeEvaluatorRequest(), {
      effectivePolicy: "local_only",
    });
    expect(downResp.model).toBe("manual-fallback");
    expect(downResp.interview_feedback.reasoning).toContain("ECONNREFUSED");
  });
});

describe("eval-check harness", () => {
  it("passes all builtin regression fixtures and privacy invariant", () => {
    const report = runEvalCheck("/nonexistent/path/for-builtin-fallback");
    expect(report.source).toBe("builtin");
    expect(report.failed).toBe(0);
    expect(report.passed).toBe(report.total);
    expect(report.total).toBeGreaterThanOrEqual(5);
  });

  it("loads and validates all disk fixtures in eval/fixtures/ (evaluator + domain)", () => {
    const report = runEvalCheck();
    expect(report.source).toBe("disk");
    expect(report.failed).toBe(0);
    expect(report.passed).toBe(report.total);
    // 5 ADR-0007 fixtures + 1 privacy invariant
    expect(report.total).toBeGreaterThanOrEqual(6);
  });
});
