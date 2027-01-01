// @see doc/subsystems/examiner-and-assistant.md
import {
  assistanceFlags, computeTransferMetric, differentTask, isEligibleTransferAttempt,
  skillVerdict, type TransferCheckRecord,
} from "@/core/assessment";
import type { RepositoryBundle } from "@/core/ports";

export async function computeWorkspaceTransferMetric(repos: RepositoryBundle) {
  const confirmed = await repos.weaknesses.list({
    statuses: ["confirmed", "improving", "resolved"],
  });
  const records: TransferCheckRecord[] = [];
  for (const gap of confirmed) {
    const rows = await repos.assessments.listBySkillId(gap.skillId);
    const attempts = Map.groupBy(
      rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), a => a.sessionId,
    );
    let firstEligibleAttempt: TransferCheckRecord["firstEligibleAttempt"] = null;
    for (const [id, assessments] of attempts) {
      const session = await repos.sessions.findById(id);
      if (!session || session.mode !== "practice" || session.stage !== "COMPLETED" ||
          session.startedAt <= gap.firstSeenAt) continue;
      const card = await repos.cards.findById(session.cardId);
      if (!card || !differentTask(gap.taskKey, card.taskKey)) continue;
      const events = await repos.observations.listBySessionId(id, { includeDeleted: true });
      const attempt = {
        variantCardId: session.cardId,
        isDifferentVariant: true,
        ...assistanceFlags(session, events),
        verdict: skillVerdict(assessments),
        evidenceInvalidated: assessments.some(a => a.evidenceInvalidated),
      };
      if (!isEligibleTransferAttempt(attempt)) continue;
      firstEligibleAttempt = attempt;
      break;
    }
    records.push({ skillId: gap.skillId, confirmedAt: gap.firstSeenAt, firstEligibleAttempt });
  }
  return computeTransferMetric(records);
}
