import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AssistLevel, SessionRecord } from "@/core/contracts";
import { AssistLevelMeta } from "@/components/ui/Badges";
import { CodingToolbar } from "@/components/coding/CodingToolbar";
import { LocaleProvider } from "@/components/lib/i18n";

const MOCK_SESSION: SessionRecord = {
  id: "sess_test_toolbar",
  cardId: "attention.self",
  snapshotDigest: "sha256:test",
  reviewItemId: null,
  parentSessionId: null,
  mode: "practice",
  strictness: "standard",
  assistLevel: "L2",
  stage: "CODING",
  pausedFromStage: null,
  endReason: null,
  solutionExposed: false,
  draftCode: "",
  draftAnswer: "",
  elapsedSeconds: 0,
  version: 1,
  pendingOperationId: null,
  aiSuggestedRating: null,
  userFinalRating: null,
  debriefSummaryJson: null,
  startedAt: "2026-12-29T00:00:00.000Z",
  updatedAt: "2026-12-29T00:00:00.000Z",
  endedAt: null,
};

function stripTagsAndDecode(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

describe("AssistLevelMeta & CodingToolbar", () => {
  const cases: Array<{
    level: AssistLevel;
    label: string;
    shortLabel: string;
    cheatsheetVisible: boolean;
    autocompleteMode: "curated" | "local" | "none";
    lintEnabled: boolean;
    descriptionKeywords: RegExp[];
  }> = [
    {
      level: "L1",
      label: "L1 · Full Hints",
      shortLabel: "L1",
      cheatsheetVisible: true,
      autocompleteMode: "curated",
      lintEnabled: true,
      descriptionKeywords: [/completions/i, /lint/i, /cheatsheet/i],
    },
    {
      level: "L2",
      label: "L2 · OA Mode",
      shortLabel: "L2",
      cheatsheetVisible: true,
      autocompleteMode: "local",
      lintEnabled: false,
      descriptionKeywords: [/autocomplete/i, /no lint/i, /cheatsheet available/i],
    },
    {
      level: "L3",
      label: "L3 · Whiteboard",
      shortLabel: "L3",
      cheatsheetVisible: false,
      autocompleteMode: "none",
      lintEnabled: false,
      descriptionKeywords: [/no autocomplete/i, /no lint/i, /cheatsheet closed/i],
    },
  ];

  it.each(cases)(
    "returns accurate metadata and feature summary for $level",
    ({ level, label, shortLabel, cheatsheetVisible, autocompleteMode, lintEnabled, descriptionKeywords }) => {
      const meta = AssistLevelMeta(level);
      expect(meta.label).toBe(label);
      expect(meta.shortLabel).toBe(shortLabel);
      expect(meta.cheatsheetVisible).toBe(cheatsheetVisible);
      expect(meta.autocompleteMode).toBe(autocompleteMode);
      expect(meta.lintEnabled).toBe(lintEnabled);
      for (const re of descriptionKeywords) {
        expect(meta.description).toMatch(re);
      }
    },
  );

  it.each(["L1", "L2", "L3"] as const)(
    "renders the selected %s description once as option text",
    (level) => {
      const html = renderToStaticMarkup(
        React.createElement(
          LocaleProvider,
          null,
          React.createElement(CodingToolbar, {
            title: "Self-Attention",
            difficulty: "medium",
            session: { ...MOCK_SESSION, assistLevel: level },
            isDrill: false,
            isCompleted: false,
            isPaused: false,
            isLearning: false,
            busy: false,
            running: false,
            assistLevel: level,
            vimEnabled: false,
            elapsedSeconds: 0,
            remainingSeconds: 900,
            savingDraft: false,
            lastSavedAt: null,
            cheatsheetOpen: false,
            onAssistChange: () => {},
            onToggleVim: () => {},
            onPauseResume: () => {},
            onToggleCheatsheet: () => {},
            onRun: () => {},
          }),
        ),
      );
      const { label, description } = AssistLevelMeta(level);
      const toolbar = stripTagsAndDecode(html);
      expect(toolbar).toContain(`${label} ${description}`);
      expect(toolbar.indexOf(description)).toBe(toolbar.lastIndexOf(description));
    },
  );
});
