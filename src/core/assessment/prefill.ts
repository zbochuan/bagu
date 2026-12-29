// @see doc/subsystems/examiner-and-assistant.md
import type {
  AssessmentRecord,
  AssessmentVerdict,
  ObservationRecord,
  RubricCriterion,
  RunnerResult,
} from "../contracts";

export function extractAssistanceTags(
  observations: readonly Pick<ObservationRecord, "deletedAt" | "eventType" | "payloadJson">[],
): string[] {
  const tags = new Set<string>();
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
    }
  }
  return [...tags];
}

export type PrefillSource =
  | "ac_unassisted"
  | "ac_assisted"
  | "test_failure"
  | "solution_revealed";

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

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "over",
  "along", "when", "both", "all", "are", "use", "using", "pass", "fail",
  "test", "case", "check", "must", "each", "your", "value", "shape",
]);

function tokenize(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9_]+/)) {
    if (raw.length < 2 || STOP_WORDS.has(raw)) continue;
    tokens.add(raw);
    for (const part of raw.split("_")) {
      if (part.length >= 2 && !STOP_WORDS.has(part)) tokens.add(part);
    }
  }
  return tokens;
}

function scoreOverlap(criterion: RubricCriterion, text: string): number {
  const critTokens = tokenize(
    [criterion.id, criterion.title, criterion.skill_id, criterion.description, ...criterion.criteria].join(" "),
  );
  const targetTokens = tokenize(text);
  let score = 0;
  for (const tok of targetTokens) {
    if (critTokens.has(tok)) score += 1;
  }
  return score;
}

function usedHints(assistanceUsed: readonly string[]): boolean {
  return assistanceUsed.some(
    (item) =>
      item.startsWith("hint") ||
      item === "hint_request" ||
      item === "pseudocode" ||
      item === "key_api",
  );
}

/**
 * Computes clearly labeled, editable pre-fill suggestions from deterministic
 * test evidence and assistance state. Never overwrites existing verified
 * verdicts (pass/partial/fail) and never fabricates verdicts without evidence.
 */
export function computeDeterministicPrefills(
  input: ComputeDeterministicPrefillsInput,
): Record<string, DeterministicPrefill> {
  const {
    rubric,
    latestRun,
    latestRunObservationId,
    assistanceUsed,
    solutionExposed,
    existingAssessments,
  } = input;

  if (rubric.length === 0) return {};
  if (!latestRun && !solutionExposed) return {};

  const existingById = new Map(existingAssessments.map((a) => [a.criterionId, a.verdict]));
  const eligible = rubric.filter((c) => {
    const verdict = existingById.get(c.id);
    return !verdict || verdict === "unassessed";
  });
  if (eligible.length === 0) return {};

  const evidenceIds = latestRunObservationId ? [latestRunObservationId] : [];
  const out: Record<string, DeterministicPrefill> = {};

  if (solutionExposed && latestRun?.verdict !== "AC") {
    for (const crit of eligible) {
      out[crit.id] = {
        criterionId: crit.id,
        verdict: "fail",
        rationale: "Suggested: solution was revealed before an independent pass.",
        evidenceIds,
        source: "solution_revealed",
      };
    }
    return out;
  }

  if (!latestRun) return out;

  const passedCount = latestRun.cases.filter((c) => c.passed).length;
  const totalCount = latestRun.cases.length;

  if (latestRun.verdict === "AC") {
    const assisted = usedHints(assistanceUsed) || solutionExposed;
    const verdict: AssessmentVerdict = assisted ? "partial" : "pass";
    const source: PrefillSource = assisted ? "ac_assisted" : "ac_unassisted";
    const countLabel = totalCount > 0 ? `${passedCount}/${totalCount} tests passed` : "AC";
    const rationale = assisted
      ? `Suggested from assisted AC (${countLabel}; review hints/reveal before confirming).`
      : `Suggested from unassisted AC (${countLabel}).`;

    for (const crit of eligible) {
      out[crit.id] = {
        criterionId: crit.id,
        verdict,
        rationale,
        evidenceIds,
        source,
      };
    }
    return out;
  }

  // Explicit test failure (WA, TLE, RE, SYNTAX_ERROR, RUNNER_ERROR)
  const failedCases = latestRun.cases.filter((c) => !c.passed);
  if (failedCases.length > 0) {
    let matchedAny = false;
    for (const crit of eligible) {
      let bestCase: (typeof failedCases)[number] | null = null;
      let bestScore = 0;
      for (const tc of failedCases) {
        const s = scoreOverlap(crit, `${tc.id} ${tc.name} ${tc.message ?? ""}`);
        if (s > bestScore) {
          bestScore = s;
          bestCase = tc;
        }
      }
      if (bestCase && bestScore > 0) {
        matchedAny = true;
        out[crit.id] = {
          criterionId: crit.id,
          verdict: "fail",
          rationale: `Suggested from failed test: ${bestCase.name} (${bestCase.verdict}).`,
          evidenceIds,
          source: "test_failure",
        };
      }
    }
    if (!matchedAny) {
      const target = eligible.find((c) => c.required) ?? eligible[0]!;
      const firstFail = failedCases[0]!;
      out[target.id] = {
        criterionId: target.id,
        verdict: "fail",
        rationale: `Suggested from failed test: ${firstFail.name} (${firstFail.verdict}).`,
        evidenceIds,
        source: "test_failure",
      };
    }
    return out;
  }

  // Whole-run failure without individual cases (e.g., SYNTAX_ERROR / RE)
  const detail = latestRun.error ? `: ${latestRun.error.split("\n")[0]}` : "";
  for (const crit of eligible) {
    out[crit.id] = {
      criterionId: crit.id,
      verdict: "fail",
      rationale: `Suggested from failing run (${latestRun.verdict}${detail}).`,
      evidenceIds,
      source: "test_failure",
    };
  }
  return out;
}
