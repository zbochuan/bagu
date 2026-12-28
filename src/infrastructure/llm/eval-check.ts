import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AssessmentRecord, ObservationRecord } from "@/core/contracts";
import {
  computeTransferMetric,
  extractWeaknessCandidatesFromSession,
  isSyntaxLookupOnly,
  type TransferCheckRecord,
} from "@/core/assessment";
import { EvaluatorAdapter, validateAndNormalizeEvaluatorOutput } from "./evaluator";
import { OutboundLlmClient } from "./outbound-client";
import {
  BUILTIN_EVAL_FIXTURES,
  EvalFixtureSchema,
  WeaknessGatingFixtureSchema,
  TransferMetricFixtureSchema,
  type EvalFixture,
  type AnyEvalFixture,
  type WeaknessGatingFixture,
  type TransferMetricFixture,
  type EvalCaseResult,
  type EvalReport,
} from "./eval-fixtures";

export * from "./eval-fixtures";

function collectJsonFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const st = statSync(fullPath);
    if (st.isDirectory()) {
      files.push(...collectJsonFiles(fullPath));
    } else if (entry.endsWith(".json")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

export function loadAllEvalFixtures(
  fixturesDir: string = path.resolve(process.cwd(), "eval/fixtures"),
): { source: "disk" | "builtin"; fixtures: AnyEvalFixture[] } {
  if (!existsSync(fixturesDir)) {
    return {
      source: "builtin",
      fixtures: BUILTIN_EVAL_FIXTURES.map((fixture) => ({
        kind: "evaluator",
        fixture,
      })),
    };
  }
  const files = collectJsonFiles(fixturesDir);
  if (files.length === 0) {
    return {
      source: "builtin",
      fixtures: BUILTIN_EVAL_FIXTURES.map((fixture) => ({
        kind: "evaluator",
        fixture,
      })),
    };
  }

  const loaded: AnyEvalFixture[] = [];
  for (const file of files) {
    const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    if (raw.category === "weakness_gating") {
      loaded.push({
        kind: "weakness_gating",
        fixture: WeaknessGatingFixtureSchema.parse(raw),
      });
    } else if (raw.category === "transfer_metric") {
      loaded.push({
        kind: "transfer_metric",
        fixture: TransferMetricFixtureSchema.parse(raw),
      });
    } else {
      loaded.push({
        kind: "evaluator",
        fixture: EvalFixtureSchema.parse(raw),
      });
    }
  }
  return { source: "disk", fixtures: loaded };
}

export function loadEvalFixtures(
  fixturesDir: string = path.resolve(process.cwd(), "eval/fixtures"),
): { source: "disk" | "builtin"; fixtures: EvalFixture[] } {
  const loaded = loadAllEvalFixtures(fixturesDir);
  return {
    source: loaded.source,
    fixtures: loaded.fixtures
      .filter((item): item is { kind: "evaluator"; fixture: EvalFixture } => item.kind === "evaluator")
      .map((item) => item.fixture),
  };
}

function runWeaknessGatingFixture(fixture: WeaknessGatingFixture): EvalCaseResult {
  const errors: string[] = [];
  const nowIso = "2026-12-28T05:00:00.000Z";

  const observations: ObservationRecord[] = fixture.observations.map((obs) => ({
    id: obs.id,
    sessionId: fixture.session_id,
    cardId: fixture.card_id,
    eventType: obs.event_type,
    payloadJson: JSON.stringify({
      skill_id: obs.skill_id,
      detail: obs.detail,
      verdict: obs.verdict,
    }),
    createdAt: nowIso,
    deletedAt: null,
  }));

  const assessments: AssessmentRecord[] = fixture.assessments.map((a, idx) => ({
    id: `asmt_${idx}_${a.criterion_id}`,
    sessionId: fixture.session_id,
    cardId: fixture.card_id,
    rubricRevision: 1,
    criterionId: a.criterion_id,
    skillId: a.skill_id,
    verdict: a.verdict,
    evidenceIds: a.evidence_ids,
    assistanceUsed: a.assistance_used,
    confidence: null,
    rationale: "",
    evaluatorType: "static",
    evaluatorModel: null,
    promptVersion: null,
    required: true,
    evidenceInvalidated: false,
    createdAt: nowIso,
  }));

  const candidates = extractWeaknessCandidatesFromSession({
    assessments,
    observations,
    defaultTaskKey: fixture.card_id,
    solutionExposed: false,
    hadAssistance: assessments.some((a) => a.assistanceUsed.length > 0),
  });

  const expectedTotal =
    fixture.expected.proposed_weakness_count +
    fixture.expected.confirmed_weakness_count;

  if (candidates.length !== expectedTotal) {
    errors.push(
      `expected ${expectedTotal} weakness candidate(s), got ${candidates.length}`,
    );
  }

  const lookupOnly = isSyntaxLookupOnly(observations, assessments, fixture.skill_id);
  if (!fixture.expected.weakness_activated && !lookupOnly) {
    errors.push(
      `expected skill "${fixture.skill_id}" to be classified as syntax_lookup-only (no weakness activated)`,
    );
  }
  if (!fixture.expected.weakness_activated && candidates.length > 0) {
    errors.push(
      `expected weakness_activated=false, but candidates were produced for: ${candidates.map((c) => c.skillId).join(", ")}`,
    );
  }
  if (fixture.expected.preserve_lookup_observations) {
    const lookupObsCount = observations.filter(
      (o) => o.eventType === "syntax_lookup" && o.deletedAt === null,
    ).length;
    if (lookupObsCount === 0) {
      errors.push("expected syntax_lookup observations to be preserved");
    }
  }
  if (fixture.expected.assistance_recorded) {
    const hasAssistance = assessments.some((a) => a.assistanceUsed.length > 0);
    if (!hasAssistance) {
      errors.push("expected assistance_used entries to be preserved on assessment");
    }
  }

  return {
    id: fixture.fixture_id,
    description: fixture.description,
    passed: errors.length === 0,
    errors,
  };
}

function runTransferMetricFixture(fixture: TransferMetricFixture): EvalCaseResult {
  const errors: string[] = [];

  for (const testCase of fixture.cases) {
    const checksBySkill = new Map(
      testCase.eligible_transfer_checks.map((check) => [check.skill_id, check]),
    );
    const records: TransferCheckRecord[] = testCase.confirmed_gaps.map((gap) => {
      const check = checksBySkill.get(gap.skill_id);
      return {
        skillId: gap.skill_id,
        confirmedAt: gap.confirmed_at,
        firstEligibleAttempt: check
          ? {
              variantCardId: check.variant_card_id,
              isDifferentVariant: check.is_different_variant,
              hadHints: check.had_hints,
              hadLookups: check.had_lookups,
              hadAutocomplete: check.had_autocomplete,
              solutionExposed: check.solution_exposed,
              verdict: check.verdict,
              evidenceInvalidated: check.evidence_invalidated,
            }
          : null,
      };
    });

    const metric = computeTransferMetric(records);
    const exp = testCase.expected;

    if (metric.passRate !== exp.pass_rate) {
      errors.push(
        `case "${testCase.name}": expected passRate=${exp.pass_rate}, got ${metric.passRate}`,
      );
    }
    if (metric.checkCoverageRate !== exp.coverage_rate) {
      errors.push(
        `case "${testCase.name}": expected coverageRate=${exp.coverage_rate}, got ${metric.checkCoverageRate}`,
      );
    }
    if (metric.checkedGapsCount !== exp.assessed_count) {
      errors.push(
        `case "${testCase.name}": expected assessedCount=${exp.assessed_count}, got ${metric.checkedGapsCount}`,
      );
    }
    if (metric.passedChecksCount !== exp.passed_count) {
      errors.push(
        `case "${testCase.name}": expected passedCount=${exp.passed_count}, got ${metric.passedChecksCount}`,
      );
    }
    if (metric.confirmedGapsCount !== exp.confirmed_gap_count) {
      errors.push(
        `case "${testCase.name}": expected confirmedGapCount=${exp.confirmed_gap_count}, got ${metric.confirmedGapsCount}`,
      );
    }
    if (metric.insufficientData !== exp.insufficient_data) {
      errors.push(
        `case "${testCase.name}": expected insufficientData=${exp.insufficient_data}, got ${metric.insufficientData}`,
      );
    }
  }

  return {
    id: fixture.fixture_id,
    description: fixture.description,
    passed: errors.length === 0,
    errors,
  };
}

export function runEvalCheck(fixturesDir?: string): EvalReport {
  const { source, fixtures } = loadAllEvalFixtures(fixturesDir);
  const results: EvalCaseResult[] = [];

  for (const item of fixtures) {
    if (item.kind === "weakness_gating") {
      results.push(runWeaknessGatingFixture(item.fixture));
      continue;
    }
    if (item.kind === "transfer_metric") {
      results.push(runTransferMetricFixture(item.fixture));
      continue;
    }

    const fixture = item.fixture;
    const errors: string[] = [];
    const rawOutput =
      typeof fixture.mockModelOutput === "string"
        ? fixture.mockModelOutput
        : JSON.stringify(fixture.mockModelOutput);

    const validated = validateAndNormalizeEvaluatorOutput(
      rawOutput,
      fixture.request,
      "eval-replay-model",
    );

    const isFallback = validated.response.model === "manual-fallback";
    if (isFallback !== fixture.expect.shouldFallback) {
      errors.push(
        `expected shouldFallback=${fixture.expect.shouldFallback}, got ${isFallback} (${validated.rejectedReason ?? "accepted"})`,
      );
    }

    const actualVerdicts = new Map(
      validated.response.assessments.map((a) => [a.criterion_id, a.verdict]),
    );
    for (const [criterionId, expectedVerdict] of Object.entries(
      fixture.expect.verdicts,
    )) {
      const actual = actualVerdicts.get(criterionId);
      if (actual !== expectedVerdict) {
        errors.push(
          `criterion "${criterionId}": expected verdict "${expectedVerdict}", got "${actual ?? "missing"}"`,
        );
      }
    }

    if (fixture.expect.requireCodingAcPreserved) {
      if (!/\bAC\b/.test(validated.response.interview_feedback.correctness)) {
        errors.push(
          `expected coding AC to be preserved in interview_feedback.correctness, got "${validated.response.interview_feedback.correctness}"`,
        );
      }
    }

    if (fixture.expect.forbidEvidenceIds) {
      const cited = new Set(
        validated.response.assessments.flatMap((a) => a.evidence_ids),
      );
      for (const badId of fixture.expect.forbidEvidenceIds) {
        if (cited.has(badId)) {
          errors.push(`forbidden evidence_id "${badId}" was accepted`);
        }
      }
    }

    results.push({
      id: fixture.id,
      description: fixture.description,
      passed: errors.length === 0,
      errors,
    });
  }

  // Always verify privacy invariant: local_only blocks external fetch with 0 calls
  const privacyErrors: string[] = [];
  let fetchCalls = 0;
  const mockFetch: typeof fetch = async () => {
    fetchCalls += 1;
    throw new Error("Should never be called");
  };
  const client = new OutboundLlmClient({
    endpoint: {
      kind: "openai_compatible",
      baseUrl: "https://api.openai.com",
      model: "gpt-4o-mini",
      optedIn: true,
    },
    fetchImpl: mockFetch,
  });
  const adapter = new EvaluatorAdapter(client);
  const sampleFixture = BUILTIN_EVAL_FIXTURES[0]!;
  const preview = adapter.previewPayload(sampleFixture.request, {
    effectivePolicy: "local_only",
  });
  if (!preview.blocked) {
    privacyErrors.push("expected local_only preview to block external host");
  }
  if (fetchCalls !== 0) {
    privacyErrors.push(`expected 0 fetch calls, got ${fetchCalls}`);
  }
  results.push({
    id: "invariant-local-only-blocks-cloud",
    description: "local_only blocks non-loopback endpoints with zero outbound calls.",
    passed: privacyErrors.length === 0,
    errors: privacyErrors,
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  return {
    source,
    total: results.length,
    passed,
    failed,
    results,
  };
}

function isDirectCliRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
}

if (isDirectCliRun()) {
  const report = runEvalCheck();
  console.log(
    `[eval:check] source=${report.source} total=${report.total} passed=${report.passed} failed=${report.failed}`,
  );
  for (const r of report.results) {
    if (r.passed) {
      console.log(`  PASS  ${r.id} — ${r.description}`);
    } else {
      console.error(`  FAIL  ${r.id} — ${r.description}`);
      for (const err of r.errors) {
        console.error(`        - ${err}`);
      }
    }
  }
  if (report.failed > 0) {
    process.exitCode = 1;
  }
}
