import crypto from "node:crypto";
import type {
  EvaluatorRequest,
  EvaluatorResponse,
  ExaminerTurnRequest,
  ExaminerTurnResponse,
  RunnerRequest,
  RunnerResult,
} from "@/core/contracts";
import type {
  ClockPort,
  IdGeneratorPort,
  LlmAdapterOptions,
  LlmEvaluatorPort,
  LlmExaminerPort,
  RunnerPort,
} from "@/core/ports";

export class SystemClock implements ClockPort {
  now(): Date {
    return new Date();
  }
  nowIso(): string {
    return new Date().toISOString();
  }
}

export class RandomIdGenerator implements IdGeneratorPort {
  nextId(prefix = "id"): string {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
}

export class UnavailableRunnerAdapter implements RunnerPort {
  async execute(request: RunnerRequest): Promise<RunnerResult> {
    return {
      verdict: "RUNNER_ERROR",
      phase: "startup",
      error: "Python runner adapter is not configured.",
      startup_ms: 0,
      import_ms: 0,
      execution_ms: 0,
      validation_ms: 0,
      stdout: "",
      stderr: "",
      truncated: false,
      stdout_truncated: false,
      stderr_truncated: false,
      cases: request.fixtures.map((f) => ({
        id: f.id,
        name: f.name,
        verdict: "RUNNER_ERROR",
        passed: false,
        phase: "startup",
        comparator_id: f.comparator_id,
        execution_ms: 0,
        validation_ms: 0,
        message: "Runner not configured.",
        error: "Runner not configured.",
        details: {},
      })),
    };
  }
}

export class OfflineExaminerAdapter implements LlmExaminerPort {
  async respond(
    request: ExaminerTurnRequest,
    _options: LlmAdapterOptions,
  ): Promise<ExaminerTurnResponse> {
    if (request.requestedHintTier === "outline") {
      return {
        message:
          "Structure your answer around: (1) core bottleneck or problem, (2) underlying mechanism, (3) key trade-offs and complexity, and (4) edge cases or failure modes.",
        hintTier: "outline",
        suggestedAction: "continue",
        model: "offline-fallback",
        promptVersion: "offline-v1",
        isFallback: true,
      };
    }
    if (request.requestedHintTier === "intuition") {
      return {
        message:
          "Focus on the core invariant first: trace the input/output shapes and boundary cases before writing details.",
        hintTier: "intuition",
        suggestedAction: "continue",
        model: "offline-fallback",
        promptVersion: "offline-v1",
        isFallback: true,
      };
    }
    if (request.requestedHintTier === "key_api") {
      return {
        message:
          "Check the relevant API primitives in the Cheatsheet Drawer for broadcasting, reduction axes, or data structures.",
        hintTier: "key_api",
        suggestedAction: "continue",
        model: "offline-fallback",
        promptVersion: "offline-v1",
        isFallback: true,
      };
    }
    if (request.requestedHintTier === "pseudocode") {
      return {
        message:
          "Outline step by step: (1) validate/normalize inputs, (2) compute core transformation, (3) apply mask/stability guard, (4) verify output shape & values.",
        hintTier: "pseudocode",
        suggestedAction: "continue",
        model: "offline-fallback",
        promptVersion: "offline-v1",
        isFallback: true,
      };
    }
    const action =
      request.stage === "DRILL_DOWN" && request.probeCountSoFar >= 1
        ? "ready_for_checklist"
        : "continue";
    return {
      message:
        action === "ready_for_checklist"
          ? "Offline mode: your answers have been saved. Proceed to Checklist Diff / Debrief to review against the static rubric."
          : "Offline Examiner: explain the key trade-off or edge case behind your approach.",
      hintTier: null,
      suggestedAction: action,
      model: "offline-fallback",
      promptVersion: "offline-v1",
      isFallback: true,
    };
  }
}

export class OfflineEvaluatorAdapter implements LlmEvaluatorPort {
  async evaluate(
    request: EvaluatorRequest,
    _options: LlmAdapterOptions,
  ): Promise<EvaluatorResponse> {
    return {
      assessments: request.rubric.map((criterion) => ({
        criterion_id: criterion.id,
        skill_id: criterion.skill_id,
        verdict: "unassessed",
        evidence_ids: [],
        assistance_used: [],
        confidence: null,
        rationale:
          "Offline mode: verify this criterion manually against the static rubric.",
      })),
      interview_feedback: {
        correctness: request.testResultSummary ?? "Review manually against fixtures.",
        independence: request.solutionExposed
          ? "Solution was exposed during this attempt."
          : "Review recorded hints and lookups in the session timeline.",
        reasoning: "No LLM evaluator configured; static rubric debrief ready.",
        expression: "Verify clarity against each rubric bullet.",
      },
      suggested_rating: null,
      suggested_rating_reason: "Offline evaluation — choose a recall rating manually or skip.",
      proposed_tasks: [],
      model: "offline-fallback",
      prompt_version: "offline-v1",
    };
  }
}
