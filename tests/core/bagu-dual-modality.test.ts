import { describe, expect, it } from "vitest";
import {
  analyzeExpressionStructure,
  buildStaticRubricDebrief,
  estimateSpokenUnits,
  formatExpressionFeedback,
  mergeExpressionFeedback,
} from "@/core/assessment";
import {
  EMPTY_BULLET_SCHEMA,
  GOLDEN_WINDOW_SECONDS,
  computeTurnPacing,
  countFilledSchemaSlots,
  formatPacingClock,
  parseBulletSchema,
  serializeBulletSchema,
} from "@/components/bagu/composer-helpers";
import {
  LOCAL_FIRST_VOICE_NOTICE,
  appendDictatedTranscript,
  detectSpeechRecognition,
  resolveDefaultSpeechLang,
  resolveSpeechErrorState,
} from "@/components/bagu/speech-helpers";
import {
  buildManualFallbackEvaluation,
  validateAndNormalizeEvaluatorOutput,
} from "@/infrastructure/llm/evaluator";
import type { EvaluatorRequest } from "@/core/contracts/llm";

describe("bullet schema serialization and parsing", () => {
  it("serializes filled slots into structured markdown and omits empty ones", () => {
    expect(serializeBulletSchema(EMPTY_BULLET_SCHEMA)).toBe("");
    expect(countFilledSchemaSlots(EMPTY_BULLET_SCHEMA)).toBe(0);

    const serialized = serializeBulletSchema({
      conclusion: "FlashAttention reduces HBM I/O by tiling Q/K/V in SRAM.",
      mechanism: "Online softmax keeps running max m and normalizer l: O(N) memory.",
      tradeoffs: "",
    });

    expect(serialized).toContain("**① One-sentence Conclusion**");
    expect(serialized).toContain("**② Core Mechanism & Formula**");
    expect(serialized).not.toContain("**③ Boundaries & Engineering Trade-offs**");

    const parsed = parseBulletSchema(serialized);
    expect(parsed).toEqual({
      conclusion: "FlashAttention reduces HBM I/O by tiling Q/K/V in SRAM.",
      mechanism: "Online softmax keeps running max m and normalizer l: O(N) memory.",
      tradeoffs: "",
    });
    expect(countFilledSchemaSlots(parsed!)).toBe(2);
  });

  it("round-trips all 3 bilingual slots and returns null for freeform prose", () => {
    const full = {
      conclusion: "本质上是用 SRAM 分块计算换取 HBM 访存降低。",
      mechanism: "Online softmax 维护 m 与 l，避免落盘 N×N 注意力矩阵。",
      tradeoffs: "小序列 overhead 更明显，需要足够大的 shared memory。",
    };
    expect(parseBulletSchema(serializeBulletSchema(full))).toEqual(full);
    expect(parseBulletSchema("Just a plain paragraph answer.")).toBeNull();
    expect(parseBulletSchema("")).toBeNull();
  });
});

describe("90s golden window pacing helper", () => {
  it("tracks golden window, wrap-up warning, and overtime phases accurately", () => {
    expect(GOLDEN_WINDOW_SECONDS).toBe(90);
    expect(formatPacingClock(0)).toBe("00:00");
    expect(formatPacingClock(90)).toBe("01:30");

    const start = computeTurnPacing(0);
    expect(start.phase).toBe("golden");
    expect(start.remainingSeconds).toBe(90);
    expect(start.progressPct).toBe(0);
    expect(start.countdownText).toBe("01:30");
    expect(start.countUpText).toBe("00:00 / 01:30");

    const wrapUp = computeTurnPacing(65);
    expect(wrapUp.phase).toBe("wrap_up");
    expect(wrapUp.remainingSeconds).toBe(25);
    expect(wrapUp.countdownText).toBe("00:25");
    expect(wrapUp.statusLabel).toBe("Wrap up");

    const overtime = computeTurnPacing(102);
    expect(overtime.phase).toBe("overtime");
    expect(overtime.overtimeSeconds).toBe(12);
    expect(overtime.remainingSeconds).toBe(0);
    expect(overtime.progressPct).toBe(100);
    expect(overtime.countdownText).toBe("+00:12");
    expect(overtime.statusLabel).toContain("Over 90s");
  });

  it("clamps negative elapsed seconds safely", () => {
    const state = computeTurnPacing(-5);
    expect(state.elapsedSeconds).toBe(0);
    expect(state.remainingSeconds).toBe(90);
  });
});

describe("Web Speech API fallback and transcript helpers", () => {
  it("detects missing, standard, and webkit SpeechRecognition safely", () => {
    const missing = detectSpeechRecognition({});
    expect(missing.supported).toBe(false);
    expect(missing.ctor).toBeNull();
    expect(missing.fallbackMessage).toContain("Bullet Schema");

    class FakeSpeech {}
    expect(detectSpeechRecognition({ SpeechRecognition: FakeSpeech }).supported).toBe(true);
    expect(detectSpeechRecognition({ webkitSpeechRecognition: FakeSpeech }).ctor).toBe(FakeSpeech);
    expect(LOCAL_FIRST_VOICE_NOTICE.toLowerCase()).toContain("local-first");
  });

  it("maps error codes and appends transcript chunks cleanly", () => {
    expect(resolveSpeechErrorState("not-allowed").status).toBe("error");
    expect(resolveSpeechErrorState("not-allowed").message).toContain("permission");
    expect(resolveSpeechErrorState("no-speech").status).toBe("idle");
    expect(resolveSpeechErrorState("aborted").message).toBeNull();
    expect(resolveSpeechErrorState("network").message).toContain("local");

    expect(appendDictatedTranscript("", "  First point. ")).toBe("First point.");
    expect(appendDictatedTranscript("First point.", "Second point.")).toBe(
      "First point. Second point.",
    );
    expect(appendDictatedTranscript("Line 1\n", "Line 2")).toBe("Line 1\nLine 2");
    expect(resolveDefaultSpeechLang("zh-CN")).toBe("zh-CN");
    expect(resolveDefaultSpeechLang("en-GB")).toBe("en-US");
  });
});

describe("expression structure analysis and evaluator integration", () => {
  it("rewards structured bullet schema answers as strong pyramid delivery", () => {
    const structured = serializeBulletSchema({
      conclusion: "FlashAttention is an IO-aware exact attention kernel that avoids materializing the N×N matrix in HBM.",
      mechanism: "It tiles Q, K, and V blocks into SRAM and uses online softmax with running max m and sum l, cutting memory from O(N^2) to O(N).",
      tradeoffs: "Trade-off: recomputes attention scores in the backward pass to save memory bandwidth, which wins on memory-bound GPUs.",
    });

    const analysis = analyzeExpressionStructure([structured]);
    expect(analysis.evaluatedTurns).toBe(1);
    expect(analysis.usedBulletSchema).toBe(true);
    expect(analysis.conclusionFirst).toBe(true);
    expect(analysis.hasClearHierarchy).toBe(true);
    expect(analysis.concisenessStatus).toBe("balanced");
    expect(analysis.scoreHint).toBe("strong");
    expect(formatExpressionFeedback(analysis)).toContain("conclusion-first");
  });

  it("flags rambling flat walls of text and handles bilingual estimation", () => {
    const longFlat = Array.from(
      { length: 45 },
      () => "well basically when you think about how attention works in transformers it reads a lot of stuff from memory",
    ).join(" ");

    expect(estimateSpokenUnits("本质上是分块计算")).toBeGreaterThan(3);
    const analysis = analyzeExpressionStructure([longFlat]);
    expect(analysis.conclusionFirst).toBe(false);
    expect(analysis.hasClearHierarchy).toBe(false);
    expect(analysis.concisenessStatus).toBe("rambling");
    expect(analysis.scoreHint).toBe("too_verbose");
    expect(analysis.suggestions.some((s) => s.includes("1-sentence conclusion"))).toBe(true);
    expect(analysis.suggestions.some((s) => s.includes("60–90s"))).toBe(true);
  });

  it("surfaces structure feedback in static debrief, manual fallback, and validated LLM output", () => {
    const request: EvaluatorRequest = {
      sessionId: "sess_expr_1",
      cardId: "bagu.flash_attention",
      rubricRevision: 1,
      rubric: [
        {
          id: "io_bottleneck",
          skill_id: "systems.io",
          required: true,
          title: "IO bottleneck",
          description: "",
          criteria: ["Explains HBM vs SRAM bottleneck."],
        },
      ],
      promptMarkdown: "Explain FlashAttention.",
      transcript: [
        {
          observationId: "msg_u1",
          role: "user",
          content: serializeBulletSchema({
            conclusion: "Essentially FlashAttention minimizes HBM reads/writes.",
            mechanism: "Tiles Q/K/V in SRAM with online softmax rescaling.",
            tradeoffs: "Extra backward FLOPs traded for lower HBM bandwidth.",
          }),
        },
      ],
      assistanceTimeline: [],
      validEvidenceIds: ["msg_u1"],
      solutionExposed: false,
    };

    const fallback = buildManualFallbackEvaluation(request, "offline");
    expect(fallback.interview_feedback.expression).toContain("Structure check (1 turn)");
    expect(fallback.interview_feedback.expression).toContain("bullet schema");

    const llmRaw = JSON.stringify({
      assessments: [
        {
          criterion_id: "io_bottleneck",
          skill_id: "systems.io",
          verdict: "pass",
          evidence_ids: ["msg_u1"],
          rationale: "Correctly identified HBM bottleneck.",
          assistance_used: [],
          confidence: 0.9,
        },
      ],
      interview_feedback: {
        correctness: "Solid.",
        independence: "Independent.",
        reasoning: "Clear.",
        expression: "Crisp delivery.",
      },
      suggested_rating: "good",
      suggested_rating_reason: "Clear recall.",
      proposed_tasks: [],
    });

    const validated = validateAndNormalizeEvaluatorOutput(llmRaw, request, "test-model");
    expect(validated.ok).toBe(true);
    expect(validated.response.interview_feedback.expression).toContain("Crisp delivery.");
    expect(validated.response.interview_feedback.expression).toContain("Structure check (1 turn)");

    const merged = mergeExpressionFeedback(
      "Structure check (1 turn): already present.",
      analyzeExpressionStructure([request.transcript[0]!.content]),
    );
    expect(merged).toBe("Structure check (1 turn): already present.");

    const staticDebrief = buildStaticRubricDebrief({
      sessionId: request.sessionId,
      cardId: request.cardId,
      rubricRevision: 1,
      rubric: request.rubric,
      validEvidenceIds: new Set(["msg_u1"]),
      assistanceUsed: [],
      latestRunVerdict: null,
      solutionExposed: false,
      mode: "practice",
      hasTargetReviewItem: true,
      userAnswers: [request.transcript[0]!.content],
      createdAt: "2026-12-29T00:00:00.000Z",
      nextId: (p) => `${p}_1`,
    });
    expect(staticDebrief.interviewFeedback.expression).toContain("conclusion-first");
  });
});
