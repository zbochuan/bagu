// @see doc/subsystems/examiner-and-assistant.md
import {
  computeTransferMetric, differentTask, skillVerdict, taskFamily, type TransferCheckRecord,
} from "@/core/assessment";
import type { RepositoryBundle } from "@/core/ports";

export async function computeWorkspaceTransferMetric(repos: RepositoryBundle) {
  const confirmed = await repos.weaknesses.list({
    statuses: ["confirmed", "improving", "resolved"],
  });
  if (!confirmed.length) return computeTransferMetric([]);

  // Read only the assessment columns needed here. Never load drafts or runner payloads per attempt.
  const [rows, reveals] = await Promise.all([
    repos.sessions.listUnassistedTransferEvidence(confirmed.map(gap => gap.skillId)),
    repos.sessions.firstSolutionReveals(),
  ]);
  const seen = new Map<string, string>();
  for (const { taskKey, revealedAt } of reveals) {
    const family = taskFamily(taskKey);
    const previous = seen.get(family);
    if (!previous || revealedAt < previous) seen.set(family, revealedAt);
  }

  const bySkill = Map.groupBy(rows, row => row.skillId);
  const records: TransferCheckRecord[] = [];
  for (const gap of confirmed) {
    const attempts = Map.groupBy(bySkill.get(gap.skillId) ?? [], row => row.sessionId);
    let firstEligibleAttempt: TransferCheckRecord["firstEligibleAttempt"] = null;
    for (const assessments of attempts.values()) {
      const session = assessments[0]!;
      if (session.startedAt <= gap.firstSeenAt || !differentTask(gap.taskKey, session.taskKey)) continue;
      const revealedAt = seen.get(taskFamily(session.taskKey));
      if (revealedAt && revealedAt <= session.startedAt) continue;
      const verdict = skillVerdict(assessments);
      if (verdict === "unassessed") continue;
      firstEligibleAttempt = {
        variantCardId: session.cardId, verdict, isDifferentVariant: true,
        hadHints: false, hadLookups: false, hadAutocomplete: false, solutionExposed: false,
        evidenceInvalidated: false,
      };
      break;
    }
    records.push({ skillId: gap.skillId, confirmedAt: gap.firstSeenAt, firstEligibleAttempt });
  }
  return computeTransferMetric(records);
}
