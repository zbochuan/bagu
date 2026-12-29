import type {
  AssessmentVerdict,
  CardType,
  DebriefSummary,
  RubricCriterion,
  WeaknessEnrollment,
  WeaknessItemRecord,
  WeaknessStatus,
} from "@/core/contracts";

export interface DrillMatchInfo {
  cardId: string;
  title: string;
  type: CardType;
}

export interface EnrollableWeaknessCandidate extends WeaknessEnrollment {
  source: "proposed" | "rubric";
  verdict?: AssessmentVerdict;
  drillMatch: DrillMatchInfo | null;
}

export interface BuildEnrollableResult {
  items: EnrollableWeaknessCandidate[];
  dismissedSkillIds: string[];
  unknownSkillIds: string[];
}

/**
 * Collects unique weak sub-points eligible for 1-click atomic review enrollment
 * from both examiner `proposedWeaknesses` and `partial`/`fail` rubric criteria.
 * Filters out skills that are dismissed or absent from the skill catalog.
 */
export function buildEnrollableWeaknessItems(params: {
  rubric: readonly RubricCriterion[];
  debrief: DebriefSummary | null;
  verdictByCriterionId: ReadonlyMap<string, { verdict: AssessmentVerdict; rationale: string }>;
  drillMatches: Readonly<Record<string, DrillMatchInfo>>;
  existingWeaknesses?: readonly WeaknessItemRecord[];
  knownSkillIds?: readonly string[];
}): EnrollableWeaknessCandidate[] {
  return classifyWeaknessCandidates(params).items;
}

export function classifyWeaknessCandidates(params: {
  rubric: readonly RubricCriterion[];
  debrief: DebriefSummary | null;
  verdictByCriterionId: ReadonlyMap<string, { verdict: AssessmentVerdict; rationale: string }>;
  drillMatches: Readonly<Record<string, DrillMatchInfo>>;
  existingWeaknesses?: readonly WeaknessItemRecord[];
  knownSkillIds?: readonly string[];
}): BuildEnrollableResult {
  const dismissedSet = new Set(
    (params.existingWeaknesses ?? [])
      .filter((w) => w.status === "dismissed")
      .map((w) => w.skillId),
  );
  const knownSet = params.knownSkillIds ? new Set(params.knownSkillIds) : null;
  const dismissedFound = new Set<string>();
  const unknownFound = new Set<string>();
  const bySkill = new Map<string, EnrollableWeaknessCandidate>();

  const register = (candidate: EnrollableWeaknessCandidate) => {
    if (bySkill.has(candidate.skillId)) return;
    if (knownSet && !knownSet.has(candidate.skillId)) {
      unknownFound.add(candidate.skillId);
      return;
    }
    if (dismissedSet.has(candidate.skillId)) {
      dismissedFound.add(candidate.skillId);
      return;
    }
    bySkill.set(candidate.skillId, candidate);
  };

  for (const pw of params.debrief?.proposedWeaknesses ?? []) {
    const drillMatch = params.drillMatches[pw.skillId] ?? null;
    register({
      skillId: pw.skillId,
      title: pw.title,
      prompt: pw.prompt,
      successCondition: pw.successCondition,
      targetCardId: drillMatch?.cardId,
      source: "proposed",
      drillMatch,
    });
  }

  for (const crit of params.rubric) {
    const entry = params.verdictByCriterionId.get(crit.id);
    if (!entry || (entry.verdict !== "partial" && entry.verdict !== "fail")) {
      continue;
    }
    const drillMatch = params.drillMatches[crit.skill_id] ?? null;
    register({
      skillId: crit.skill_id,
      title: `Gap in ${crit.skill_id}: ${crit.title}`,
      prompt:
        entry.rationale.trim() ||
        `Practice "${crit.title}" (${crit.skill_id}) independently without hints.`,
      successCondition: `Pass an independent check on "${crit.skill_id}" (${crit.title}).`,
      targetCardId: drillMatch?.cardId,
      source: "rubric",
      verdict: entry.verdict,
      drillMatch,
    });
  }

  return {
    items: Array.from(bySkill.values()),
    dismissedSkillIds: Array.from(dismissedFound),
    unknownSkillIds: Array.from(unknownFound),
  };
}

/**
 * Returns examiner `proposedWeaknesses` that have not yet produced a weakness
 * row or transition (so learners can still queue them after completion).
 */
export function buildOutstandingProposals(params: {
  debrief: DebriefSummary | null;
  weaknesses: readonly WeaknessItemRecord[];
  knownSkillIds?: readonly string[];
}): DebriefSummary["proposedWeaknesses"] {
  if (!params.debrief) return [];
  const knownSet = params.knownSkillIds ? new Set(params.knownSkillIds) : null;
  const existingSkills = new Set(params.weaknesses.map((w) => w.skillId));
  const transitionedSkills = new Set(
    (params.debrief.weaknessTransitions ?? []).map((t) => t.skillId),
  );
  const seen = new Set<string>();
  const out: DebriefSummary["proposedWeaknesses"] = [];

  for (const pw of params.debrief.proposedWeaknesses) {
    if (seen.has(pw.skillId)) continue;
    seen.add(pw.skillId);
    if (knownSet && !knownSet.has(pw.skillId)) continue;
    if (existingSkills.has(pw.skillId) || transitionedSkills.has(pw.skillId)) {
      continue;
    }
    out.push(pw);
  }
  return out;
}

export const WEAKNESS_PROGRESSION_STEPS: readonly WeaknessStatus[] = [
  "confirmed",
  "improving",
  "resolved",
];

/**
 * Computes human-readable status progression label for completion feedback.
 */
export function formatWeaknessStatusStep(status: WeaknessStatus): string {
  switch (status) {
    case "proposed":
      return "Proposed";
    case "confirmed":
      return "Confirmed";
    case "improving":
      return "Improving";
    case "resolved":
      return "Resolved";
    case "dismissed":
      return "Dismissed";
  }
}

export function isActiveWeaknessStatus(status: WeaknessStatus): boolean {
  return status === "proposed" || status === "confirmed" || status === "improving";
}
