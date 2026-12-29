// @see doc/subsystems/session-and-scheduling.md
import type { SessionMode, SessionStage } from "../contracts";

export interface BaguPromptParts {
  openingPrompt: string;
  outlineItems: string[];
  outlineMarkdown: string;
}

const OUTLINE_HEADING_RE =
  /^#{2,4}\s*(?:key concepts to cover|outline|key concepts|答题框架|考察要点|核心要点)\s*:?\s*$/i;
const ANY_HEADING_RE = /^#{1,6}\s+/;
const LEADING_H1_RE = /^#\s+[^\n]*\n+/;

/**
 * Splits a bagu card's markdown prompt into the single open-ended opening
 * question (with any outline section and redundant H1 stripped) and its
 * structural outline bullets.
 */
export function extractBaguPromptParts(promptMarkdown: string): BaguPromptParts {
  const normalized = promptMarkdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return { openingPrompt: "", outlineItems: [], outlineMarkdown: "" };
  }

  const lines = normalized.split("\n");
  const openingLines: string[] = [];
  const outlineLines: string[] = [];
  let inOutlineSection = false;

  for (const line of lines) {
    if (OUTLINE_HEADING_RE.test(line.trim())) {
      inOutlineSection = true;
      continue;
    }
    if (inOutlineSection) {
      if (ANY_HEADING_RE.test(line.trim())) {
        inOutlineSection = false;
        openingLines.push(line);
      } else {
        outlineLines.push(line);
      }
    } else {
      openingLines.push(line);
    }
  }

  const openingRaw = openingLines.join("\n").trim();
  const openingPrompt =
    openingRaw.replace(LEADING_H1_RE, "").trim() || openingRaw;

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
 * Builds an on-demand outline hint listing only structural framing dimensions
 * (never giving away conclusions or formulas). Falls back to rubric titles when
 * a card omits a `### Key Concepts to Cover` section.
 */
export function formatBaguOutlineHint(
  promptMarkdown: string,
  rubricTitles: readonly string[] = [],
): string {
  const { outlineItems, outlineMarkdown } = extractBaguPromptParts(promptMarkdown);
  const items =
    outlineItems.length > 0
      ? outlineItems
      : rubricTitles.map((t) => t.trim()).filter(Boolean);

  if (items.length > 0) {
    return [
      "**Outline dimensions** *(framing only — derive the explanations yourself)*:",
      ...items.map((item) => `- ${item}`),
    ].join("\n");
  }

  if (outlineMarkdown) {
    return [
      "**Outline dimensions** *(framing only — derive the explanations yourself)*:",
      outlineMarkdown,
    ].join("\n");
  }

  return "Structure your answer around: (1) the core bottleneck or problem, (2) the underlying mechanism, (3) key trade-offs and complexity, and (4) edge cases or failure modes.";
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
