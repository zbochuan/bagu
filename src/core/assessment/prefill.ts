// @see doc/subsystems/examiner-and-assistant.md
import type {
  AssistLevel,
  AssessmentRecord,
  AssessmentVerdict,
  ObservationRecord,
  RubricCriterion,
  RunnerResult,
} from "../contracts";

export function extractAssistanceTags(
  observations: readonly Pick<ObservationRecord, "deletedAt" | "eventType" | "payloadJson">[],
  assistLevel?: AssistLevel,
): string[] {
  const tags = new Set<string>();
  if (assistLevel === "L1") tags.add("L1");
  for (const obs of observations) {
    if (obs.deletedAt !== null) continue;
    if (obs.eventType === "hint_request") {
      try {
        const parsed = JSON.parse(obs.payloadJson) as { tier?: string };
        tags.add(parsed.tier ? `hint:${parsed.tier}` : "hint");
      } catch {
        tags.add("hint");
      }
    } else if (obs.eventType === "syntax_lookup") {
      tags.add("syntax_lookup");
    } else if (obs.eventType === "solution_reveal") {
      tags.add("solution_reveal");
    } else if (obs.eventType === "assist_change" && obs.payloadJson.includes('"L1"')) {
      tags.add("L1");
    }
  }
  return [...tags];
}

export type PrefillSource =
  | "ac_unassisted"
  | "test_failure";

export interface DeterministicPrefill {
  criterionId: string;
  verdict: AssessmentVerdict;
  rationale: string;
  evidenceIds: string[];
  source: PrefillSource;
}

export interface ComputeDeterministicPrefillsInput {
  rubric: readonly RubricCriterion[];
  latestRun: RunnerResult | null;
  latestRunObservationId: string | null;
  assistanceUsed: readonly string[];
  solutionExposed: boolean;
  existingAssessments: readonly Pick<AssessmentRecord, "criterionId" | "verdict">[];
}

/** A runner can attest to test results only. Other criteria need their own evidence. */
export function computeDeterministicPrefills(
  input: ComputeDeterministicPrefillsInput,
): Record<string, DeterministicPrefill> {
  const { rubric, latestRun: run, latestRunObservationId: id } = input;
  if (!id || !run?.cases.length || input.solutionExposed || input.assistanceUsed.length) return {};
  if (!rubric.some(c => c.id === "correctness")) return {};
  if (input.existingAssessments.some(a =>
    a.criterionId === "correctness" && a.verdict !== "unassessed"
  )) return {};

  const failure = run.cases.find(c => !c.passed);
  const pass = run.verdict === "AC" && !failure;
  if (!pass && !(run.verdict === "WA" && failure)) return {};
  return {
    correctness: {
      criterionId: "correctness",
      verdict: pass ? "pass" : "fail",
      rationale: pass
        ? `All ${run.cases.length} test cases passed.`
        : `Failed test: ${failure?.name}.`,
      evidenceIds: [id],
      source: pass ? "ac_unassisted" : "test_failure",
    },
  };
}
