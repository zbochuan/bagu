import type {
  AssessmentVerdict,
  CardType,
  DebriefSummary,
  RubricCriterion,
  WeaknessEnrollment,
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

/**
 * Collects unique weak sub-points eligible for 1-click atomic review enrollment
 * from both examiner `proposedWeaknesses` and `partial`/`fail` rubric criteria.
 */
export function buildEnrollableWeaknessItems(params: {
  rubric: readonly RubricCriterion[];
  debrief: DebriefSummary | null;
  verdictByCriterionId: ReadonlyMap<string, { verdict: AssessmentVerdict; rationale: string }>;
  drillMatches: Readonly<Record<string, DrillMatchInfo>>;
}): EnrollableWeaknessCandidate[] {
  const bySkill = new Map<string, EnrollableWeaknessCandidate>();

  for (const pw of params.debrief?.proposedWeaknesses ?? []) {
    if (bySkill.has(pw.skillId)) continue;
    const drillMatch = params.drillMatches[pw.skillId] ?? null;
    bySkill.set(pw.skillId, {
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
    if (bySkill.has(crit.skill_id)) continue;
    const drillMatch = params.drillMatches[crit.skill_id] ?? null;
    bySkill.set(crit.skill_id, {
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

  return Array.from(bySkill.values());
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
