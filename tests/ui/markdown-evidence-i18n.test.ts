import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  extractDisplayMathBlock,
  renderMathToHtml,
  tokenizeInline,
} from "@/components/ui/markdown-math";
import { MarkdownView } from "@/components/ui/MarkdownView";
import {
  buildEvidenceMap,
  formatSkillLabel,
  resolveEvidenceTarget,
} from "@/components/coding/evidence-labels";
import { LocaleProvider, resolveInitialLocale, translate } from "@/components/lib/i18n";
import { formatDomainLabel } from "@/components/lib/ui-types";
import { BaguAnswerComposer } from "@/components/bagu/BaguAnswerComposer";
import { ReferenceAnswerPanel } from "@/components/bagu/ReferenceAnswerPanel";
import { serializeBulletSchema } from "@/components/bagu/composer-helpers";
import type { ExaminerMessageRecord, ObservationRecord, RunnerResult } from "@/core/contracts";

describe("KaTeX math rendering and isolation", () => {
  it("parses inline math tokens and preserves code, escaped dollars, prices, and shell vars", () => {
    expect(tokenizeInline("Scale by $1 / \\sqrt{d_k}$ here.")).toEqual([
      { type: "text", value: "Scale by " },
      { type: "math", value: "1 / \\sqrt{d_k}" },
      { type: "text", value: " here." },
    ]);

    expect(tokenizeInline("Inline code `$a + b$` stays code")).toEqual([
      { type: "text", value: "Inline code " },
      { type: "code", value: "$a + b$" },
      { type: "text", value: " stays code" },
    ]);

    expect(tokenizeInline("Escaped \\$100 price")).toEqual([
      { type: "text", value: "Escaped $100 price" },
    ]);

    for (const literal of [
      "It costs $10 and $20.",
      "Range is $10-$20 per month.",
      "Price is $100.",
      "Run echo $HOME and $PATH.",
      "Pair $a + b$ and $10",
    ]) {
      const tokens = tokenizeInline(literal);
      if (literal.startsWith("Pair")) {
        expect(tokens.filter((t) => t.type === "math")).toHaveLength(1);
      } else {
        expect(tokens.filter((t) => t.type === "math")).toHaveLength(0);
      }
    }

    expect(tokenizeInline("Single ($Q$) and zero $0$ and $O(N)$").filter((t) => t.type === "math")).toHaveLength(3);
  });

  it("extracts single-line and multi-line display math blocks", () => {
    const single = extractDisplayMathBlock(
      ["$$\\text{softmax}(z) = \\frac{e^z}{\\sum e^z}$$"],
      0,
    );
    expect(single).toEqual({
      tex: "\\text{softmax}(z) = \\frac{e^z}{\\sum e^z}",
      nextIndex: 1,
    });

    const multi = extractDisplayMathBlock(
      ["$$\\begin{aligned}", "a &= b \\\\", "c &= d", "\\end{aligned}$$", "after"],
      0,
    );
    expect(multi?.nextIndex).toBe(4);
    expect(multi?.tex).toContain("\\begin{aligned}");
    expect(multi?.tex).toContain("\\end{aligned}");

    expect(extractDisplayMathBlock(["$$unclosed math"], 0)).toBeNull();
  });

  it("renders LaTeX safely with trust disabled and zero errors for real content formulas", () => {
    const sdpa = renderMathToHtml(
      "\\text{Attention}(Q, K, V) = \\text{softmax}\\!\\left(\\frac{QK^\\top}{\\sqrt{d_k}} + M\\right) V",
      true,
    );
    expect(sdpa).toContain("katex-display");
    expect(sdpa).not.toContain("katex-error");

    const rope = renderMathToHtml(
      "\\begin{pmatrix} x'_{2i} \\\\ x'_{2i+1} \\end{pmatrix} = \\begin{pmatrix} x_{2i}\\cos(m\\theta_i) \\\\ x_{2i}\\sin(m\\theta_i) \\end{pmatrix}",
      true,
    );
    expect(rope).toContain("katex-display");
    expect(rope).not.toContain("katex-error");

    const untrusted = renderMathToHtml("\\url{javascript:alert(1)}", false);
    expect(untrusted).not.toContain("<a ");
  });

  it("renders MarkdownView with inline/block math and isolates fenced bash blocks", () => {
    const md = [
      "Scale by $1/\\sqrt{d_k}$ and **$O(N)$**.",
      "",
      "$$\\text{CE}(z, y) = \\text{logsumexp}(z) - z_y$$",
      "",
      "```bash",
      "echo $HOME $$ $a$",
      "```",
      "",
      "Price is $10 and $20, code `$x$`.",
    ].join("\n");

    const html = renderToStaticMarkup(React.createElement(MarkdownView, { content: md }));
    expect(html).toContain("katex-display");
    expect(html).toContain("katex");
    expect(html).toContain("echo $HOME $$ $a$");
    expect(html).toContain("$10 and $20");
    expect(html).toMatch(/<code[^>]*>\$x\$<\/code>/);
    expect(html).not.toContain("katex-error");
  });
});

describe("Semantic evidence pills", () => {
  const sampleRunFail: RunnerResult = {
    verdict: "WA",
    phase: "complete",
    startup_ms: 10,
    import_ms: 20,
    execution_ms: 42,
    validation_ms: 5,
    stdout: "",
    stderr: "",
    truncated: false,
    stdout_truncated: false,
    stderr_truncated: false,
    error: null,
    cases: [
      { id: "c1", name: "Basic 2D", passed: true, verdict: "AC", phase: "complete", execution_ms: 10, validation_ms: 2, message: "", error: null, details: {} },
      { id: "c2", name: "Mask Test", passed: false, verdict: "WA", phase: "validation", execution_ms: 12, validation_ms: 3, message: "Shape mismatch", error: null, details: {} },
    ],
  };

  const messages: ExaminerMessageRecord[] = [
    {
      id: "msg_user_1",
      sessionId: "sess_1",
      stage: "FOLLOW_UP",
      role: "user",
      content: "We divide by sqrt(d_k) to keep variance at 1.",
      hintTier: null,
      metaJson: "{}",
      createdAt: "2026-01-01T00:00:01Z",
      deletedAt: null,
    },
    {
      id: "msg_hint_1",
      sessionId: "sess_1",
      stage: "CODING",
      role: "examiner",
      content: "Use keepdims=True.",
      hintTier: "intuition",
      metaJson: "{}",
      createdAt: "2026-01-01T00:00:00Z",
      deletedAt: null,
    },
  ];

  const observations: ObservationRecord[] = [
    {
      id: "obs_run_1",
      sessionId: "sess_1",
      cardId: "attention.self",
      eventType: "code_run",
      payloadJson: JSON.stringify({ verdict: "WA", passedCount: 1, totalCount: 2, runnerResult: sampleRunFail }),
      createdAt: "2026-01-01T00:00:02Z",
      deletedAt: null,
    },
    {
      id: "obs_lookup_1",
      sessionId: "sess_1",
      cardId: "attention.self",
      eventType: "syntax_lookup",
      payloadJson: JSON.stringify({ title: "Transformer Math" }),
      createdAt: "2026-01-01T00:00:03Z",
      deletedAt: null,
    },
  ];

  it("maps raw message and observation IDs to EN and ZH semantic targets", () => {
    const enMap = buildEvidenceMap(observations, messages, "en");
    const zhMap = buildEvidenceMap(observations, messages, "zh");

    expect(resolveEvidenceTarget("msg_user_1", enMap, "en")).toMatchObject({
      kind: "message",
      label: "Turn 1 Answer",
    });
    expect(resolveEvidenceTarget("msg_user_1", zhMap, "zh")).toMatchObject({
      kind: "message",
      label: "第 1 轮回答",
    });
    expect(resolveEvidenceTarget("msg_hint_1", enMap, "en").label).toBe("Hint · Intuition");
    expect(resolveEvidenceTarget("obs_run_1", enMap, "en")).toMatchObject({
      kind: "run",
      runNumber: 1,
      label: "Run #1 · Mask Test Failed",
    });
    expect(resolveEvidenceTarget("obs_run_1", zhMap, "zh").label).toBe("第 1 次运行 · Mask Test 未通过");
    expect(resolveEvidenceTarget("obs_lookup_1", enMap, "en").label).toBe("Cheatsheet · Transformer Math");

    const unknown = resolveEvidenceTarget("obs_7f3a9c12b4e1", enMap, "en");
    expect(unknown.kind).toBe("unknown");
    expect(unknown.label).toBe("Archived Record");
    expect(unknown.label).not.toContain("obs_");
  });

  it("formats dotted skill IDs into readable labels", () => {
    expect(formatSkillLabel("tensor.mask_broadcast")).toBe("Mask Broadcast");
    expect(formatSkillLabel("attention.scaling")).toBe("Scaling");
  });
});

describe("EN/ZH locale helpers", () => {
  it("resolves persisted locale safely and translates core keys", () => {
    expect(resolveInitialLocale(null)).toBe("en");
    expect(resolveInitialLocale("fr")).toBe("en");
    expect(resolveInitialLocale("zh")).toBe("zh");
    expect(resolveInitialLocale("en")).toBe("en");

    expect(translate("en", "nav.commandCenter")).toBe("Command Center");
    expect(translate("zh", "nav.commandCenter")).toBe("作战台");
    expect(translate("en", "settings.deleteAllEvidence")).toBe("Delete All Raw Evidence");
    expect(translate("zh", "settings.deleteAllEvidence")).toBe("清空全部原始证据");
  });

  it("formats domain slugs safely without leaking prototype keys", () => {
    expect(formatDomainLabel("ai_coding")).toBe("AI Coding");
    expect(formatDomainLabel("algorithms")).toBe("Algorithms");
    expect(formatDomainLabel("constructor")).toBe("Constructor");
    expect(formatDomainLabel("__proto__")).toBe("Proto");
  });

  it("renders BaguAnswerComposer Bullet Schema and ReferenceAnswerPanel cleanly in EN and ZH", () => {
    const schemaAnswer = serializeBulletSchema({
      conclusion: "Uses tiled SRAM softmax.",
      mechanism: "Online max tracking.",
      tradeoffs: "Extra recomputation in backward.",
    });
    const refAnswer = {
      intuition: "Keep working tiles inside SRAM.",
      diagram_format: "ascii" as const,
      spoken_script: {
        conclusion: "Avoid HBM round-trips.",
        mechanism: "Rescale running softmax.",
        tradeoffs: "Trades FLOPs for memory bandwidth.",
      },
      pitfalls: [],
    };
    const cjkRe = /[\u4e00-\u9fff]/;

    const composerProps = {
      answer: schemaAnswer, turnKey: "t1", isPaused: false, busy: false,
      sending: false, hintLoading: null, onChange: () => {},
      onSubmit: () => {}, onHint: () => {}, onGiveUp: () => {},
    };
    const composerEn = renderToStaticMarkup(
      React.createElement(LocaleProvider, {
        initialLocale: "en",
        children: React.createElement(BaguAnswerComposer, composerProps),
      }),
    );
    const composerZh = renderToStaticMarkup(
      React.createElement(LocaleProvider, {
        initialLocale: "zh",
        children: React.createElement(BaguAnswerComposer, composerProps),
      }),
    );
    // Include tooltips and accessible names as well as the visible text.
    expect(composerEn).not.toMatch(cjkRe);
    expect(composerZh).toContain("一句话定性结论");

    const refEn = renderToStaticMarkup(
      React.createElement(LocaleProvider, {
        initialLocale: "en",
        children: React.createElement(ReferenceAnswerPanel, {
          referenceAnswer: refAnswer, contextLabel: "Learning mode",
        }),
      }),
    );
    const refZh = renderToStaticMarkup(
      React.createElement(LocaleProvider, {
        initialLocale: "zh",
        children: React.createElement(ReferenceAnswerPanel, {
          referenceAnswer: refAnswer, contextLabel: "学习模式",
        }),
      }),
    );
    expect(refEn.replace(/<[^>]+>/g, " ")).not.toMatch(cjkRe);
    expect(refZh).toContain("一句话结论 · ~10s");
    expect(refZh).toContain("核心机制与算账 · ~50s");
    expect(refZh).toContain("工程权衡与边界 · ~30s");
  });
});
