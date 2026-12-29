// @see doc/subsystems/examiner-and-assistant.md

export type ConcisenessStatus = "terse" | "balanced" | "dense" | "rambling";
export type ExpressionScoreHint =
  | "strong"
  | "needs_structure"
  | "too_verbose"
  | "insufficient";

export interface ExpressionAnalysis {
  evaluatedTurns: number;
  conclusionFirst: boolean;
  hasClearHierarchy: boolean;
  concisenessStatus: ConcisenessStatus;
  usedBulletSchema: boolean;
  scoreHint: ExpressionScoreHint;
  summary: string;
  suggestions: string[];
}

const SCHEMA_HEADING_RE =
  /(?:①\s*One-sentence Conclusion|②\s*Core Mechanism|③\s*Boundaries|一句话定性结论|核心机制与量化公式|适用边界与工程)/i;

const CONCLUSION_CUE_RE =
  /^(?:\*\*|#+|\s)*(?:①|1[.)、]|tl;dr|in short|in summary|essentially|core idea|conclusion|bottom line|一句话|本质上?|核心(?:在于|思想|结论)?|结论(?:是|先行)?|简单来说?|总结(?:一下|来说)?)/i;

const HIERARCHY_MARKER_RE =
  /(?:^|\n)\s*(?:[-*+•]\s+|\d+[.)、]\s+|[①②③④⑤]|\*\*[^*\n]+:\*\*|#{1,4}\s+)/m;

const TRANSITION_CUE_RE =
  /(?:\bfirst(?:ly)?\b[\s\S]*\bsecond(?:ly)?\b|\btrade-?offs?\b[\s\S]*\bboundar|首先[\s\S]*(?:其次|第二|然后|最后)|一方面[\s\S]*另一方面|原因[\s\S]*权衡)/i;

const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/g;

/**
 * Estimates spoken-word equivalents across English, Chinese, and mixed answers.
 * Approximates ~1.6 CJK characters per spoken English word unit for pacing checks.
 */
export function estimateSpokenUnits(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjkCount = (trimmed.match(CJK_RE) ?? []).length;
  const nonCjk = trimmed.replace(CJK_RE, " ");
  const latinWords = nonCjk
    .split(/\s+/)
    .filter((token) => /[a-z0-9]/i.test(token)).length;
  return Math.round(latinWords + cjkCount / 1.6);
}

function firstSentence(text: string): string {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  // Skip standalone markdown heading lines such as "**① One-sentence Conclusion**"
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  let target = lines[0] ?? "";
  if (
    lines.length > 1 &&
    /^(?:\*\*[^*]+\*\*|#{1,4}\s+.+)$/.test(target) &&
    SCHEMA_HEADING_RE.test(target)
  ) {
    target = lines[1] ?? target;
  }
  const match = target.match(/^(.+?[。！？.!?])(?:\s|$)/);
  return (match?.[1] ?? target).trim();
}

function hasWallOfText(text: string): boolean {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs.some((p) => {
    const units = estimateSpokenUnits(p);
    const hasBullets = HIERARCHY_MARKER_RE.test(p);
    return !hasBullets && units >= 140;
  });
}

function evaluateConciseness(answers: readonly string[]): {
  status: ConcisenessStatus;
  avgUnits: number;
  wallOfText: boolean;
} {
  const unitCounts = answers.map(estimateSpokenUnits);
  const avgUnits =
    unitCounts.reduce((acc, n) => acc + n, 0) / Math.max(1, unitCounts.length);
  const maxUnits = Math.max(...unitCounts);
  const wallOfText = answers.some(hasWallOfText);

  if (avgUnits < 18 && maxUnits < 30) {
    return { status: "terse", avgUnits, wallOfText };
  }
  if (maxUnits > 260 || avgUnits > 210 || (wallOfText && maxUnits > 160)) {
    return { status: "rambling", avgUnits, wallOfText };
  }
  if (avgUnits > 140 || wallOfText) {
    return { status: "dense", avgUnits, wallOfText };
  }
  return { status: "balanced", avgUnits, wallOfText };
}

const SCHEMA_LINE_HEADING_RE =
  /^(?:\*\*|#{1,4}\s*)?(①\s*One-sentence Conclusion|②\s*Core Mechanism(?:\s*&\s*Formula)?|③\s*Boundaries(?:\s*&\s*Engineering Trade-offs)?|一句话定性结论|核心机制与量化公式|适用边界与工程(?:\s*Trade-off)?)(?:\*\*)?\s*$/i;

const CONCLUSION_SLOT_RE = /^(?:①\s*One-sentence Conclusion|一句话定性结论)$/i;

interface SchemaTurnInspection {
  isSchemaTurn: boolean;
  startsWithPopulatedConclusion: boolean;
  populatedSlotCount: number;
  hasMultipleOrganizedPoints: boolean;
}

function inspectSchemaTurn(text: string): SchemaTurnInspection {
  const lines = text.replace(/\r\n/g, "\n").trim().split("\n");
  let sawHeading = false;
  let firstContentKind: "preamble" | "conclusion" | "other_slot" | null = null;
  let activeSlot: { isConclusion: boolean; lines: string[] } | null = null;
  const slots: Array<{ isConclusion: boolean; lines: string[] }> = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const match = SCHEMA_LINE_HEADING_RE.exec(trimmed);
    if (match?.[1]) {
      sawHeading = true;
      const isConclusion = CONCLUSION_SLOT_RE.test(match[1].trim());
      if (firstContentKind === null) {
        firstContentKind = isConclusion ? "conclusion" : "other_slot";
      }
      activeSlot = { isConclusion, lines: [] };
      slots.push(activeSlot);
      continue;
    }
    if (activeSlot) {
      activeSlot.lines.push(line);
    } else if (trimmed.length > 0 && firstContentKind === null) {
      firstContentKind = "preamble";
    }
  }

  if (!sawHeading) {
    return {
      isSchemaTurn: false,
      startsWithPopulatedConclusion: false,
      populatedSlotCount: 0,
      hasMultipleOrganizedPoints: false,
    };
  }

  const populatedSlots = slots.filter(
    (s) => s.lines.join("\n").trim().length > 0,
  );
  const firstSlotBody = slots[0]?.lines.join("\n").trim() ?? "";
  const startsWithPopulatedConclusion =
    firstContentKind === "conclusion" && firstSlotBody.length > 0;
  const hasMultipleOrganizedPoints =
    populatedSlots.length >= 2 ||
    populatedSlots.some((s) => HIERARCHY_MARKER_RE.test(s.lines.join("\n")));

  return {
    isSchemaTurn: true,
    startsWithPopulatedConclusion,
    populatedSlotCount: populatedSlots.length,
    hasMultipleOrganizedPoints,
  };
}

/**
 * Deterministic, local-first expression structure analysis for Bagu answers.
 * Checks conclusion-first framing, structural hierarchy, and 90s verbosity.
 */
export function analyzeExpressionStructure(
  answers: readonly string[],
): ExpressionAnalysis {
  const nonEmpty = answers.map((a) => a.trim()).filter(Boolean);
  if (nonEmpty.length === 0) {
    return {
      evaluatedTurns: 0,
      conclusionFirst: false,
      hasClearHierarchy: false,
      concisenessStatus: "terse",
      usedBulletSchema: false,
      scoreHint: "insufficient",
      summary: "No written or dictated answer recorded to analyze expression structure.",
      suggestions: [
        "Open with a 1-sentence conclusion, then cover mechanism/formula and trade-offs within 90s.",
      ],
    };
  }

  const turnInspections = nonEmpty.map((a) => {
    const schema = inspectSchemaTurn(a);
    const turnConclusionFirst = schema.isSchemaTurn
      ? schema.startsWithPopulatedConclusion
      : CONCLUSION_CUE_RE.test(a) ||
        (() => {
          const opener = firstSentence(a);
          const openerUnits = estimateSpokenUnits(opener);
          return openerUnits > 0 && openerUnits <= 32 && a.length > opener.length + 10;
        })();

    const turnHasHierarchy = schema.isSchemaTurn
      ? schema.hasMultipleOrganizedPoints
      : HIERARCHY_MARKER_RE.test(a) ||
        TRANSITION_CUE_RE.test(a) ||
        a.split("\n").filter((l) => l.trim().length > 0).length >= 3;

    return { schema, turnConclusionFirst, turnHasHierarchy };
  });

  const usedBulletSchema = turnInspections.some((t) => t.schema.isSchemaTurn);
  const conclusionFirstCount = turnInspections.filter((t) => t.turnConclusionFirst).length;
  const structuredCount = turnInspections.filter((t) => t.turnHasHierarchy).length;

  const conclusionFirst = conclusionFirstCount > nonEmpty.length / 2;
  const hasClearHierarchy = structuredCount > nonEmpty.length / 2;

  const { status: concisenessStatus, wallOfText } = evaluateConciseness(nonEmpty);

  const suggestions: string[] = [];
  if (!conclusionFirst) {
    suggestions.push(
      "Lead with a 1-sentence conclusion before explaining implementation steps.",
    );
  }
  if (!hasClearHierarchy) {
    suggestions.push(
      "Group points into 3 crisp layers: ① conclusion, ② mechanism/formula, ③ boundaries & trade-offs.",
    );
  }
  if (concisenessStatus === "rambling") {
    suggestions.push(
      "Trim preamble and side tangents to fit a tight 60–90s spoken window.",
    );
  } else if (concisenessStatus === "dense" || wallOfText) {
    suggestions.push(
      "Break dense paragraphs into scannable bullets or short signposted clauses.",
    );
  } else if (concisenessStatus === "terse") {
    suggestions.push(
      "Expand slightly with one concrete mechanism, formula, or engineering trade-off.",
    );
  }

  let scoreHint: ExpressionScoreHint;
  if (concisenessStatus === "rambling") {
    scoreHint = "too_verbose";
  } else if (conclusionFirst && hasClearHierarchy && concisenessStatus === "balanced") {
    scoreHint = "strong";
  } else {
    scoreHint = "needs_structure";
  }

  const traits: string[] = [];
  traits.push(conclusionFirst ? "conclusion-first" : "delayed conclusion");
  traits.push(hasClearHierarchy ? "clear hierarchy" : "flat structure");
  traits.push(
    concisenessStatus === "balanced"
      ? "fits ~90s pacing"
      : concisenessStatus === "rambling"
        ? "likely rambling (>90s)"
        : concisenessStatus === "dense"
          ? "dense phrasing"
          : "brief/sparse",
  );
  if (usedBulletSchema) traits.push("bullet schema");

  const summary = `Structure check (${nonEmpty.length} turn${nonEmpty.length === 1 ? "" : "s"}): ${traits.join(" · ")}.`;

  return {
    evaluatedTurns: nonEmpty.length,
    conclusionFirst,
    hasClearHierarchy,
    concisenessStatus,
    usedBulletSchema,
    scoreHint,
    summary,
    suggestions,
  };
}

export function formatExpressionFeedback(analysis: ExpressionAnalysis): string {
  if (analysis.suggestions.length === 0) {
    return `${analysis.summary} Strong pyramid delivery for spoken interviews.`;
  }
  return `${analysis.summary} Next: ${analysis.suggestions.join(" ")}`;
}

export function mergeExpressionFeedback(
  baseFeedback: string,
  analysis: ExpressionAnalysis,
): string {
  const trimmed = baseFeedback.trim();
  if (analysis.evaluatedTurns === 0) {
    return trimmed || formatExpressionFeedback(analysis);
  }
  const structured = formatExpressionFeedback(analysis);
  if (!trimmed) return structured;
  if (trimmed.includes("Structure check (")) return trimmed;
  return `${trimmed}\n${structured}`;
}
