// @see doc/subsystems/examiner-and-assistant.md
import type { AssessmentRecord, ObservationRecord, SessionRecord } from "../contracts";

type Evidence = Pick<ObservationRecord, "eventType" | "payloadJson">;
type SessionAssistance = Pick<SessionRecord, "assistLevel" | "clearedL1">;

export function assessmentAssistLevel(session: SessionAssistance) {
  return session.clearedL1 ? "L1" : session.assistLevel;
}

export function assistanceFlags(session: SessionAssistance & Pick<SessionRecord, "solutionExposed">, events: readonly Evidence[]) {
  return {
    hadHints: events.some(e => e.eventType === "hint_request"),
    hadLookups: events.some(e => e.eventType === "syntax_lookup"),
    hadAutocomplete: assessmentAssistLevel(session) === "L1" || events.some(e =>
      e.eventType === "assist_change" && e.payloadJson.includes('"L1"')),
    solutionExposed: session.solutionExposed || events.some(e => e.eventType === "solution_reveal"),
  };
}

// The guided Python exercise and the interview problem use the same pair search.
export function taskFamily(key: string) {
  return key === "pycourse.04_dicts_lookup" ? "algo.two_sum" : key;
}

export function differentTask(origin: string | null, next: string) {
  return origin !== null && taskFamily(origin) !== taskFamily(next);
}

/** Aggregate one skill per attempt. A single passed row cannot hide a gap. */
export function skillVerdict(rows: readonly Pick<AssessmentRecord, "verdict" | "required" | "evidenceInvalidated">[]): AssessmentRecord["verdict"] {
  if (!rows.length || rows.some(a => a.evidenceInvalidated)) return "unassessed";
  if (rows.some(a => a.verdict === "fail")) return "fail";
  if (rows.some(a => a.verdict === "partial")) return "partial";
  if (rows.some(a => a.required && a.verdict !== "pass")) return "unassessed";
  return rows.some(a => a.verdict === "pass") ? "pass" : "unassessed";
}
