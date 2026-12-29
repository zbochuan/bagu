// @see doc/subsystems/session-and-scheduling.md
import type {
  AssessmentRecord,
  CardType,
  EndReason,
  SessionMode,
  SessionStage,
} from "../contracts";
import { canExpandBaguChecklist } from "./bagu-prompt";
import { canRevealSolution } from "./fsm";

export interface RedoEligibilityInput {
  mode: SessionMode;
  stage: SessionStage;
  endReason: EndReason | null;
  solutionExposed: boolean;
  assessments: ReadonlyArray<Pick<AssessmentRecord, "verdict">>;
}

/**
 * Determines whether a Practice session should surface the 1-click
 * "Hide Answer · Redo Now" hypercorrection retry CTA.
 */
export function shouldOfferRedoSession(input: RedoEligibilityInput): boolean {
  if (input.mode !== "practice") return false;
  if (input.endReason === "gave_up" || input.stage === "GUIDED_REVIEW") {
    return true;
  }
  if (
    input.solutionExposed &&
    (input.stage === "CHECKLIST_DIFF" ||
      input.stage === "DEBRIEF" ||
      input.stage === "COMPLETED")
  ) {
    return true;
  }
  return input.assessments.some(
    (a) => a.verdict === "partial" || a.verdict === "fail",
  );
}

/**
 * Determines whether a bagu card's structured reference model answer may be
 * returned to the client and displayed.
 */
export function canRevealReferenceAnswer(
  cardType: CardType,
  mode: SessionMode,
  stage: SessionStage,
  endReason: EndReason | null,
  pausedFromStage: SessionStage | null = null,
): boolean {
  if (canRevealSolution(mode, stage, endReason)) return true;
  if (cardType === "bagu") {
    return canExpandBaguChecklist(mode, stage, pausedFromStage);
  }
  return false;
}
