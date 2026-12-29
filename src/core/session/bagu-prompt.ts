// @see doc/subsystems/session-and-scheduling.md
import type { ExaminerMessageRecord, SessionMode, SessionStage } from "../contracts";

export interface BaguPromptParts {
  openingPrompt: string;
  outlineItems: string[];
  outlineMarkdown: string;
}

const OUTLINE_HEADING_RE =
  /^(#{2,4})\s*(?:key concepts to cover|outline|key concepts|答题框架|考察要点|核心要点)\s*:?\s*$/i;
const ANY_HEADING_RE = /^(#{1,6})\s+/;
const LEADING_H1_RE = /^#\s+[^\n]*(?:\n+|$)/;

/**
 * Neutral fallback framing used when a bagu card lacks a curated `outline`
 * hint. Deliberately avoids copying study bullets or rubric titles verbatim
 * so answers, formulas, and numeric rules of thumb never leak prematurely.
 */
export const NEUTRAL_OUTLINE_HINT =
  "Structure your answer around: (1) the core bottleneck or problem, (2) the underlying mechanism, (3) key trade-offs and complexity, and (4) edge cases or failure modes.";

/**
 * Splits a bagu card's markdown prompt into the single open-ended opening
 * question (with any outline section, nested subheadings under it, and
 * redundant leading H1 stripped) and its extracted outline bullets.
 */
export function extractBaguPromptParts(promptMarkdown: string): BaguPromptParts {
  const normalized = promptMarkdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return { openingPrompt: "", outlineItems: [], outlineMarkdown: "" };
  }

  const lines = normalized.split("\n");
  const openingLines: string[] = [];
  const outlineLines: string[] = [];
  let outlineHeadingLevel: number | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    const outlineMatch = trimmed.match(OUTLINE_HEADING_RE);
    if (outlineMatch) {
      outlineHeadingLevel = outlineMatch[1]!.length;
      continue;
    }
    if (outlineHeadingLevel !== null) {
      const headingMatch = trimmed.match(ANY_HEADING_RE);
      if (headingMatch && headingMatch[1]!.length <= outlineHeadingLevel) {
        outlineHeadingLevel = null;
        openingLines.push(line);
      } else {
        outlineLines.push(line);
      }
    } else {
      openingLines.push(line);
    }
  }

  const openingRaw = openingLines.join("\n").trim();
  const openingPrompt = openingRaw.replace(LEADING_H1_RE, "").trim();

  const outlineItems = outlineLines
    .map((line) => line.trim())
    .filter((line) => /^[-*+]\s+/.test(line) || /^\d+[.)]\s+/.test(line))
    .map((line) => line.replace(/^(?:[-*+]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);

  return {
    openingPrompt,
    outlineItems,
    outlineMarkdown: outlineLines.join("\n").trim(),
  };
}

/**
 * Returns the neutral framing hint fallback for cards without a curated
 * `tier: outline` hint entry in frontmatter.
 */
export function formatBaguOutlineHint(): string {
  return NEUTRAL_OUTLINE_HINT;
}

/**
 * Returns true when a message is the recorded examiner opening prompt
 * (as opposed to a hint response or later follow-up).
 */
export function isOpeningPromptMessage(
  msg: Pick<ExaminerMessageRecord, "role" | "metaJson">,
  requiredSource?: "card_prompt" | "follow_up_0",
): boolean {
  if (msg.role !== "examiner" || !msg.metaJson) return false;
  try {
    const meta = JSON.parse(msg.metaJson) as { kind?: string; source?: string };
    if (meta.kind !== "opening_prompt") return false;
    return requiredSource ? meta.source === requiredSource : true;
  } catch {
    return false;
  }
}

/**
 * Practice bagu sessions lock the full Checklist Diff rubric until grilling
 * finishes or the learner explicitly gives up (`End & Reveal Checklist`).
 * Learning mode stays open for study.
 */
export function canExpandBaguChecklist(
  mode: SessionMode,
  stage: SessionStage,
  pausedFromStage: SessionStage | null = null,
): boolean {
  if (mode === "learning") return true;
  const effectiveStage = stage === "PAUSED" ? (pausedFromStage ?? stage) : stage;
  return (
    effectiveStage === "CHECKLIST_DIFF" ||
    effectiveStage === "DEBRIEF" ||
    effectiveStage === "GUIDED_REVIEW" ||
    effectiveStage === "COMPLETED"
  );
}

/**
 * Neutral examiner opening used when a bagu card lacks `follow_up_prompts` and
 * has no non-outline question text, preventing outline bullets from leaking in
 * the opening transcript message.
 */
export const NEUTRAL_LEARNING_OPENING =
  "Explain the core mechanism, trade-offs, and key failure modes for this topic in your own words.";

/**
 * Computes whether the Learning-mode Key Concepts outline is expanded.
 * Auto-expands by default once the learner submits an answer or completes the
 * session, while letting an explicit manual toggle override that default.
 */
export function resolveLearningOutlineVisible(params: {
  manualOpen: boolean | null;
  userTurnCount: number;
  isCompleted: boolean;
}): boolean {
  const defaultOpen = params.userTurnCount > 0 || params.isCompleted;
  return params.manualOpen ?? defaultOpen;
}

/**
 * Resolves the prompt card Markdown for BaguArenaView.
 * For Learning cards with an outline section, omits the outline fallback when
 * `openingPrompt` is empty so outline-only cards stay collapsed until toggled.
 */
export function resolveBaguPromptDisplay(params: {
  mode: SessionMode;
  isChecklistUnlocked: boolean;
  promptMarkdown: string;
}): {
  openingPrompt: string;
  outlineMarkdown: string;
  useFoldedLearningOutline: boolean;
  promptCardMarkdown: string;
} {
  const { openingPrompt, outlineMarkdown } = extractBaguPromptParts(params.promptMarkdown);
  const isPractice = params.mode === "practice";
  const isLearning = params.mode === "learning";
  const useFoldedLearningOutline = isLearning && Boolean(outlineMarkdown);
  const promptCardMarkdown = useFoldedLearningOutline
    ? openingPrompt
    : isPractice && !params.isChecklistUnlocked
      ? openingPrompt || params.promptMarkdown
      : params.promptMarkdown;
  return { openingPrompt, outlineMarkdown, useFoldedLearningOutline, promptCardMarkdown };
}
