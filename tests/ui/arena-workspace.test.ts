import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardFixtureSchema, type DebriefSummary } from "@/core/contracts";
import { LocaleProvider, type Locale } from "@/components/lib/i18n";
import { canRunCode } from "@/components/coding/CodingToolbar";
import { RatingPanel } from "@/components/coding/RatingPanel";
import { fitPaneSizes } from "@/components/ui/ResizablePanes";
import {
  PreCodingAlignmentStrip,
  resolveAlignmentVariant,
  type PreCodingAlignmentStripProps,
} from "@/components/coding/PreCodingAlignmentStrip";

describe("coding workspace", () => {
  const visible = { left: true, right: true };
  it("fits both dividers and the editor even with oversized or stale preferences", () => {
    for (const width of [918, 964, 1220, 1380, 2300]) {
      for (const preferred of [{ left: 420, right: 640 }, { left: -200, right: Number.NaN }]) {
        const { rendered, max } = fitPaneSizes(width, preferred, visible);
        expect(rendered.left).toBeGreaterThanOrEqual(258);
        expect(rendered.right).toBeGreaterThanOrEqual(280);
        expect(rendered.left).toBeLessThanOrEqual(max.left);
        expect(rendered.right).toBeLessThanOrEqual(max.right);
        expect(width - rendered.left - rendered.right - 20).toBeGreaterThanOrEqual(360);
      }
    }
  });

  it("only reserves space for visible sides and restores the preferred widths on a wider screen", () => {
    const preferred = { left: 418, right: 442 };
    expect(fitPaneSizes(964, preferred, visible).rendered.left).toBeLessThan(418);
    expect(fitPaneSizes(964, preferred, { left: true, right: false }).rendered).toEqual({ left: 418, right: 0 });
    expect(fitPaneSizes(964, preferred, { left: false, right: true }).rendered).toEqual({ left: 0, right: 442 });
    expect(fitPaneSizes(1380, preferred, visible).rendered).toEqual({ left: 418, right: 442 });
  });

  it("shares the runner stage guard with the keyboard shortcut", () => {
    for (const stage of ["CODING", "FOLLOW_UP", "GUIDED_REVIEW"] as const) expect(canRunCode(stage)).toBe(true);
    for (const stage of ["PAUSED", "COMPLETED", "DEBRIEF", "PROMPT", undefined] as const) expect(canRunCode(stage)).toBe(false);
  });
});

describe("private planning notes", () => {
  function render(props: Partial<PreCodingAlignmentStripProps>, initialLocale: Locale) {
    return renderToStaticMarkup(
      React.createElement(LocaleProvider, {
        initialLocale,
        children: React.createElement(PreCodingAlignmentStrip, { sessionId: "test", defaultOpen: true, ...props }),
      }),
    );
  }

  it("uses only public fixture hints for cards outside tensor domains", () => {
    const fixture = CardFixtureSchema.parse({ id: "x", name: "public", comparator_id: "tensor_allclose" });
    expect(resolveAlignmentVariant({ fixtures: [fixture] })).toBe("tensor");
    expect(resolveAlignmentVariant({ fixtures: [{ ...fixture, is_hidden: true }] })).toBe("algorithm");
    expect(resolveAlignmentVariant({ cardType: "leetcode", domain: "algorithms" })).toBe("algorithm");
    expect(resolveAlignmentVariant({ cardType: "syntax_drill", domain: "python_basics" })).toBe("algorithm");
  });

  it.each(["zh", "en"] as const)("uses neutral prompts for Practice and a valid learning example in %s", (locale) => {
    const algorithm = render({ cardType: "leetcode" }, locale);
    const tensor = render({ cardType: "ai_coding" }, locale);
    expect(algorithm).toContain(locale === "zh" ? "核心思路" : "Approach");
    expect(tensor).toContain(locale === "zh" ? "张量维度" : "Tensor Shapes");
    expect(algorithm + tensor).not.toMatch(/dict mapping|哈希表|O\(n\)|row max|行最大值|\(B,|->/);
    expect(render({ cardType: "ai_coding", learning: true }, locale)).toContain("(B,M,K) @ (B,K,N) → (B,M,N)");
  });
});

describe("rating provenance", () => {
  it.each(["static", "manual", "llm"] as const)("labels suggestions from %s", (evaluatorType) => {
    const debrief: DebriefSummary = {
      sessionId: "test", cardId: "attention.self", rubricRevision: 1, coverageComplete: false,
      requiredUnassessedIds: [], assessments: [], evaluatorType, warnings: [], proposedWeaknesses: [],
      interviewFeedback: { correctness: "", independence: "", reasoning: "", expression: "" },
      suggestedRating: "hard", suggestedRatingReason: null,
    };
    const html = renderToStaticMarkup(React.createElement(RatingPanel, {
      mode: "practice", isCompleted: false, completing: false, suggestedRating: debrief.suggestedRating,
      userFinalRating: null, debrief, fsrsPreview: null, selectedRating: "good",
      setSelectedRating: () => {}, handleConfirm: () => {},
    }));
    expect(html.includes("AI suggests")).toBe(evaluatorType === "llm");
    expect(html.includes("Offline suggestion")).toBe(evaluatorType === "static");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});
