import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCardMarkdown } from "@/core/content";
import type { CardRecord, CardSnapshotRecord } from "@/core/contracts";
import { deriveConservativeSuggestedRating } from "@/core/assessment";
import {
  canExpandBaguChecklist,
  extractBaguPromptParts,
  formatBaguOutlineHint,
} from "@/core/session";
import { setupHarness } from "./harness";

async function seedBaguCard(repos: Awaited<ReturnType<typeof setupHarness>>["repos"]) {
  const nowIso = "2026-12-28T05:00:00.000Z";
  const raw = readFileSync("content/bagu/flash-attention.md", "utf8");
  const parsed = parseCardMarkdown(raw, "content/bagu/flash-attention.md");
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error("Failed to parse flash-attention.md");

  for (const skillId of parsed.card.frontmatter.skill_ids) {
    await repos.skills.upsert({
      id: skillId,
      name: skillId,
      domain: "transformers",
      description: "",
      createdAt: nowIso,
    });
  }

  const card: CardRecord = {
    id: parsed.card.frontmatter.card_id,
    slug: parsed.card.frontmatter.slug,
    type: "bagu",
    title: parsed.card.frontmatter.title,
    domain: parsed.card.frontmatter.domain,
    difficulty: parsed.card.frontmatter.difficulty,
    tags: parsed.card.frontmatter.tags,
    source: "seed",
    taskKey: parsed.card.frontmatter.task_key,
    contentPath: parsed.card.contentPath,
    contentRevision: parsed.card.frontmatter.content_revision,
    rubricRevision: parsed.card.frontmatter.rubric_revision,
    contentHash: parsed.card.contentHash,
    rubricHash: parsed.card.rubricHash,
    fixturesHash: parsed.card.fixturesHash,
    activeSnapshotDigest: parsed.card.snapshotDigest,
    timeBudgetMin: parsed.card.frontmatter.time_budget_min,
    skillIds: parsed.card.frontmatter.skill_ids,
    cheatsheetRefs: parsed.card.frontmatter.cheatsheet_refs,
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: nowIso,
  };

  const snapshot: CardSnapshotRecord = {
    digest: parsed.card.snapshotDigest,
    cardId: card.id,
    contentRevision: card.contentRevision,
    rubricRevision: card.rubricRevision,
    contentHash: card.contentHash,
    rubricHash: card.rubricHash,
    fixturesHash: card.fixturesHash,
    payload: parsed.snapshotPayload,
    createdAt: nowIso,
  };

  await repos.cards.upsert(card);
  await repos.snapshots.insertIfAbsent(snapshot);
  return { card, snapshot };
}

describe("bagu prompt parsing and single-focus helpers", () => {
  it("strips the H1 title and Key Concepts outline from every seed bagu card", () => {
    const dir = "content/bagu";
    const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
    expect(files.length).toBeGreaterThanOrEqual(6);

    for (const file of files) {
      const parsed = parseCardMarkdown(readFileSync(join(dir, file), "utf8"), `${dir}/${file}`);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      const parts = extractBaguPromptParts(parsed.snapshotPayload.prompt_markdown);
      expect(parts.openingPrompt).toBeTruthy();
      expect(parts.openingPrompt).not.toMatch(/^#\s+/);
      expect(parts.openingPrompt).not.toMatch(/Key Concepts to Cover/i);
      expect(parts.outlineItems.length).toBeGreaterThanOrEqual(3);
      for (const bullet of parts.outlineItems) {
        expect(parts.openingPrompt).not.toContain(bullet);
      }
    }
  });

  it("preserves sections that follow the outline heading and formats framing-only hints", () => {
    const md = [
      "# Sample Title",
      "",
      "Explain how X works.",
      "",
      "### Key Concepts to Cover",
      "- Dimension A",
      "- Dimension B",
      "",
      "### Constraints",
      "Assume single-GPU execution.",
    ].join("\n");

    const parts = extractBaguPromptParts(md);
    expect(parts.openingPrompt).toContain("Explain how X works.");
    expect(parts.openingPrompt).toContain("Assume single-GPU execution.");
    expect(parts.openingPrompt).not.toContain("Dimension A");
    expect(parts.outlineItems).toEqual(["Dimension A", "Dimension B"]);

    const hint = formatBaguOutlineHint(md, ["Ignored title"]);
    expect(hint).toContain("- Dimension A");
    expect(hint).toContain("- Dimension B");
    expect(hint).not.toContain("Ignored title");

    // Falls back to rubric titles only (not detailed criteria conclusions)
    const fallbackHint = formatBaguOutlineHint("Explain Y in detail.", ["Memory bottleneck", "Scaling trade-offs"]);
    expect(fallbackHint).toContain("- Memory bottleneck");
    expect(fallbackHint).toContain("- Scaling trade-offs");
  });

  it("locks Checklist Diff in Practice mode until grilling ends or give-up", () => {
    expect(canExpandBaguChecklist("practice", "PROMPT")).toBe(false);
    expect(canExpandBaguChecklist("practice", "DRILL_DOWN")).toBe(false);
    expect(canExpandBaguChecklist("practice", "PAUSED", "PROMPT")).toBe(false);
    expect(canExpandBaguChecklist("practice", "PAUSED", "DRILL_DOWN")).toBe(false);

    expect(canExpandBaguChecklist("practice", "CHECKLIST_DIFF")).toBe(true);
    expect(canExpandBaguChecklist("practice", "DEBRIEF")).toBe(true);
    expect(canExpandBaguChecklist("practice", "GUIDED_REVIEW")).toBe(true);
    expect(canExpandBaguChecklist("practice", "COMPLETED")).toBe(true);
    expect(canExpandBaguChecklist("practice", "PAUSED", "CHECKLIST_DIFF")).toBe(true);

    expect(canExpandBaguChecklist("learning", "PROMPT")).toBe(true);
    expect(canExpandBaguChecklist("learning", "DRILL_DOWN")).toBe(true);
  });

  it("treats outline hint usage as assisted recall when suggesting ratings", () => {
    const suggested = deriveConservativeSuggestedRating({
      mode: "practice",
      hasTargetReviewItem: true,
      solutionExposed: false,
      assistanceUsed: ["hint:outline"],
      latestRunVerdict: null,
      assessments: [{ verdict: "pass", required: true }],
    });
    expect(suggested.rating).toBe("hard");
  });
});

describe("bagu Practice single-focus session flow", () => {
  it("opens Practice with only the open-ended card prompt (no outline, no follow_up_prompts[0])", async () => {
    const { app, repos } = await setupHarness();
    const { card, snapshot } = await seedBaguCard(repos);

    const practiceStart = await app.startSession({ cardId: card.id, mode: "practice" });
    const practiceDetail = await app.getSessionDetail(practiceStart.session.id);
    expect(practiceDetail.messages).toHaveLength(1);
    const opening = practiceDetail.messages[0]!;
    expect(opening.role).toBe("examiner");
    expect(opening.content).toContain("FlashAttention");
    expect(opening.content).not.toContain("Key Concepts to Cover");
    expect(opening.content).not.toBe(snapshot.payload.follow_up_prompts[0]);
    expect(JSON.parse(opening.metaJson)).toMatchObject({
      kind: "opening_prompt",
      source: "card_prompt",
    });

    // Learning mode keeps the existing follow_up_prompts[0] opening
    const learningStart = await app.startSession({ cardId: card.id, mode: "learning" });
    const learningDetail = await app.getSessionDetail(learningStart.session.id);
    expect(learningDetail.messages[0]?.content).toBe(snapshot.payload.follow_up_prompts[0]);
    expect(JSON.parse(learningDetail.messages[0]!.metaJson)).toMatchObject({
      kind: "opening_prompt",
      source: "follow_up_0",
    });
  });

  it("serves structural outline dimensions on demand and logs hint_request with tier outline", async () => {
    let llmCalled = false;
    const { app, repos } = await setupHarness({
      examiner: {
        async respond() {
          llmCalled = true;
          throw new Error("Should not call LLM for static bagu outline hint");
        },
      },
    });
    const { card, snapshot } = await seedBaguCard(repos);
    const currentSettings = await repos.settings.get();
    await repos.settings.save({
      ...currentSettings,
      activeProviderId: "claude-cli",
      providers: [
        {
          providerId: "claude-cli",
          displayName: "Claude",
          kind: "claude",
          baseUrl: "http://127.0.0.1:0",
          model: "test",
          optedIn: true,
          optedInAt: "2026-12-28T05:00:00.000Z",
          tokenBudget: 4096,
        },
      ],
    });

    const { session } = await app.startSession({ cardId: card.id, mode: "practice" });
    const hintRes = await app.requestHint({
      sessionId: session.id,
      expectedVersion: session.version,
      tier: "outline",
    });

    expect(llmCalled).toBe(false);
    expect(hintRes.stale).toBe(false);
    expect(hintRes.isFallback).toBe(false);
    expect(hintRes.message?.hintTier).toBe("outline");
    expect(hintRes.message?.content).toContain("IO-awareness: HBM vs. on-chip SRAM");
    expect(hintRes.message?.content).toContain("Online softmax rescaling invariance");
    // Must not leak key_api conclusion formulas
    const keyApiHint = snapshot.payload.hints.find((h) => h.tier === "key_api")?.content ?? "";
    expect(keyApiHint).toBeTruthy();
    expect(hintRes.message?.content).not.toContain(keyApiHint);

    expect(hintRes.observation?.eventType).toBe("hint_request");
    expect(JSON.parse(hintRes.observation!.payloadJson)).toMatchObject({
      tier: "outline",
      messageId: hintRes.message?.id,
    });

    const detail = await app.getSessionDetail(session.id);
    expect(detail.observations.some((o) => o.eventType === "hint_request")).toBe(true);
  });

  it("uses follow_up_prompts[0] as the first drill-down probe after a Practice card opening", async () => {
    const { app, repos } = await setupHarness({
      examiner: {
        async respond(req) {
          return {
            message: "fallback probe",
            hintTier: null,
            suggestedAction: "continue",
            model: "offline-fallback",
            promptVersion: "v1",
            isFallback: true,
          };
        },
      },
    });
    const { card, snapshot } = await seedBaguCard(repos);
    const { session } = await app.startSession({ cardId: card.id, mode: "practice" });

    const turn1 = await app.submitAnswer({
      sessionId: session.id,
      expectedVersion: session.version,
      answer: "FlashAttention fuses QK^T, softmax, and PV in SRAM to reduce HBM traffic.",
    });
    expect(turn1.session.stage).toBe("DRILL_DOWN");
    expect(turn1.examinerMessage?.content).toBe(snapshot.payload.follow_up_prompts[0]);
    expect(canExpandBaguChecklist("practice", turn1.session.stage)).toBe(false);

    // Give up unlocks Checklist Diff via GUIDED_REVIEW
    const givenUp = await app.giveUp({
      sessionId: session.id,
      expectedVersion: turn1.session.version,
    });
    expect(givenUp.session.stage).toBe("GUIDED_REVIEW");
    expect(canExpandBaguChecklist("practice", givenUp.session.stage)).toBe(true);
  });
});
