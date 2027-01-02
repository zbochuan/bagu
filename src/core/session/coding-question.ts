// @see doc/subsystems/session-and-scheduling.md
import type { CardType, ExaminerMessageRecord, SessionRecord } from "../contracts";

function metadata(message: ExaminerMessageRecord) {
  try {
    return JSON.parse(message.metaJson) as { kind?: string; carriedQuestion?: boolean } | null;
  } catch {
    return null;
  }
}

// Both sides stay visible in the thread. Neither side belongs to the interview.
export function isCodingQuestion(message: ExaminerMessageRecord): boolean {
  return message.stage === "CODING" && metadata(message)?.kind === "coding_question";
}

export function assessmentDraft(
  session: SessionRecord,
  type: CardType,
  messages: ExaminerMessageRecord[],
): string {
  if (type === "bagu") return session.draftAnswer;
  // A question already in the composer when tests pass stays editable. Only
  // an explicit Reply can turn that carried draft into an interview answer.
  const opening = messages.find(m => m.stage === "FOLLOW_UP" && m.role === "examiner");
  if (opening && metadata(opening)?.carriedQuestion) return "";
  return opening || session.stage === "FOLLOW_UP" ? session.draftAnswer : "";
}
