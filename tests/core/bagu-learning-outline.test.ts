import { describe, expect, it } from "vitest";
import type { CardRecord, CardSnapshotRecord } from "@/core/contracts";
import {
  NEUTRAL_LEARNING_OPENING,
  canExpandBaguChecklist,
  resolveBaguPromptDisplay,
  resolveLearningOutlineVisible,
} from "@/core/session";
import { setupHarness } from "./harness";

describe("Learning mode collapsible Key Concepts outline", () => {
  it("supports initial collapse, manual show/hide, auto-expand after submission, and manual hide again", () => {
    // Initially collapsed before first answer
    expect(resolveLearningOutlineVisible({ manualOpen: null, userTurnCount: 0, isCompleted: false })).toBe(false);
    // Manual show before submission
    expect(resolveLearningOutlineVisible({ manualOpen: true, userTurnCount: 0, isCompleted: false })).toBe(true);
    // Manual hide before submission
    expect(resolveLearningOutlineVisible({ manualOpen: false, userTurnCount: 0, isCompleted: false })).toBe(false);
    // Auto-expand once first answer is submitted (manualOpen reset to null on 0 -> 1)
    expect(resolveLearningOutlineVisible({ manualOpen: null, userTurnCount: 1, isCompleted: false })).toBe(true);
    // Learner can explicitly hide again AFTER submission
    expect(resolveLearningOutlineVisible({ manualOpen: false, userTurnCount: 1, isCompleted: false })).toBe(false);
    // Completed session expands by default, and still lets learner hide manually
    expect(resolveLearningOutlineVisible({ manualOpen: null, userTurnCount: 0, isCompleted: true })).toBe(true);
    expect(resolveLearningOutlineVisible({ manualOpen: false, userTurnCount: 1, isCompleted: true })).toBe(false);
  });

  it("keeps outline-only cards collapsed without duplicating bullets", () => {
    const outlineOnly = [
      "# DDP vs. FSDP",
      "",
      "### Key Concepts to Cover",
      "- 16 bytes/param mixed-precision AdamW memory accounting",
      "- AllGather + ReduceScatter collectives",
    ].join("\n");

    const learningDisplay = resolveBaguPromptDisplay({
      mode: "learning",
      isChecklistUnlocked: true,
      promptMarkdown: outlineOnly,
    });
    expect(learningDisplay.useFoldedLearningOutline).toBe(true);
    expect(learningDisplay.openingPrompt).toBe("");
    expect(learningDisplay.promptCardMarkdown).toBe("");
    expect(learningDisplay.outlineMarkdown).toContain("16 bytes/param");

    // Practice mode stays locked before completion
    expect(canExpandBaguChecklist("practice", "PROMPT")).toBe(false);
    expect(canExpandBaguChecklist("practice", "DRILL_DOWN")).toBe(false);
    expect(canExpandBaguChecklist("practice", "CHECKLIST_DIFF")).toBe(true);
  });

  it("does not leak outline bullets in the examiner opening message for Learning cards without follow_up_prompts", async () => {
    const { app, repos } = await setupHarness();
    const nowIso = "2026-12-29T00:00:00.000Z";
    const promptWithOutline = [
      "# FlashAttention",
      "",
      "Explain why FlashAttention avoids materializing the full attention matrix.",
      "",
      "### Key Concepts to Cover",
      "- HBM vs SRAM bandwidth bottleneck",
      "- Online softmax running max rescaling",
    ].join("\n");

    const card: CardRecord = {
      id: "bagu.no_followups",
      slug: "bagu-no-followups",
      type: "bagu",
      title: "FlashAttention No Followups",
      domain: "transformers",
      difficulty: "medium",
      tags: ["attention"],
      source: "seed",
      taskKey: "bagu.no_followups",
      contentPath: "content/bagu/no-followups.md",
      contentRevision: 1,
      rubricRevision: 1,
      contentHash: "h1",
      rubricHash: "r1",
      fixturesHash: "f1",
      activeSnapshotDigest: "sha256:no_followups",
      timeBudgetMin: 10,
      skillIds: ["attention.flash"],
      cheatsheetRefs: [],
      archivedAt: null,
      compatibilityFlag: false,
      updatedAt: nowIso,
    };

    const snapshot: CardSnapshotRecord = {
      digest: card.activeSnapshotDigest,
      cardId: card.id,
      contentRevision: 1,
      rubricRevision: 1,
      contentHash: "h1",
      rubricHash: "r1",
      fixturesHash: "f1",
      payload: {
        card_id: card.id,
        type: "bagu",
        title: card.title,
        domain: card.domain,
        difficulty: card.difficulty,
        skill_ids: card.skillIds,
        task_key: card.taskKey,
        content_revision: 1,
        rubric_revision: 1,
        time_budget_min: 10,
        cheatsheet_refs: [],
        prompt_markdown: promptWithOutline,
        starter_code: "",
        solution_code: "",
        entrypoint: "",
        fixtures: [],
        hints: [],
        follow_up_prompts: [],
        rubric: [
          {
            id: "c1",
            skill_id: "attention.flash",
            title: "Explain SRAM tiling",
            description: "Explains tiling",
            required: true,
            criteria: ["Explains tiling"],
          },
        ],
      },
      createdAt: nowIso,
    };

    await repos.skills.upsert({
      id: "attention.flash",
      name: "FlashAttention",
      domain: "transformers",
      description: "",
      createdAt: nowIso,
    });
    await repos.cards.upsert(card);
    await repos.snapshots.insertIfAbsent(snapshot);

    const { session } = await app.startSession({ cardId: card.id, mode: "learning" });
    const detail = await app.getSessionDetail(session.id);
    const opening = detail.messages[0]?.content ?? "";
    expect(opening).toBe("Explain why FlashAttention avoids materializing the full attention matrix.");
    expect(opening).not.toContain("HBM vs SRAM bandwidth bottleneck");
    expect(opening).not.toContain("Online softmax running max rescaling");
    expect(NEUTRAL_LEARNING_OPENING.length).toBeGreaterThan(0);

    // Outline-only card without follow_up_prompts uses NEUTRAL_LEARNING_OPENING
    const card2: CardRecord = {
      ...card,
      id: "bagu.outline_only_no_fu",
      slug: "bagu-outline-only-no-fu",
      taskKey: "bagu.outline_only_no_fu",
      activeSnapshotDigest: "sha256:outline_only_no_fu",
    };
    const snapshot2: CardSnapshotRecord = {
      ...snapshot,
      digest: card2.activeSnapshotDigest,
      cardId: card2.id,
      payload: {
        ...snapshot.payload,
        card_id: card2.id,
        task_key: card2.taskKey,
        prompt_markdown: "# Topic\n\n### Key Concepts to Cover\n- Secret bullet 1\n- Secret bullet 2",
        follow_up_prompts: [],
      },
    };
    await repos.cards.upsert(card2);
    await repos.snapshots.insertIfAbsent(snapshot2);

    const { session: s2 } = await app.startSession({ cardId: card2.id, mode: "learning" });
    const detail2 = await app.getSessionDetail(s2.id);
    expect(detail2.messages[0]?.content).toBe(NEUTRAL_LEARNING_OPENING);
    expect(detail2.messages[0]?.content).not.toContain("Secret bullet 1");
  });
});
