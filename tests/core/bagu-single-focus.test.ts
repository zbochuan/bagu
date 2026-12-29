import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCardMarkdown } from "@/core/content";
import type { CardRecord, CardSnapshotRecord } from "@/core/contracts";
import { deriveConservativeSuggestedRating } from "@/core/assessment";
import {
  NEUTRAL_OUTLINE_HINT,
  canExpandBaguChecklist,
  extractBaguPromptParts,
  formatBaguOutlineHint,
  isOpeningPromptMessage,
} from "@/core/session";
import { setupHarness } from "./harness";

async function seedBaguCardFromFile(
  repos: Awaited<ReturnType<typeof setupHarness>>["repos"],
  filePath = "content/bagu/flash-attention.md",
) {
  const nowIso = "2026-12-28T05:00:00.000Z";
  const raw = readFileSync(filePath, "utf8");
  const parsed = parseCardMarkdown(raw, filePath);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error(`Failed to parse ${filePath}`);

  for (const skillId of parsed.card.frontmatter.skill_ids) {
    await repos.skills.upsert({
      id: skillId,
      name: skillId,
      domain: parsed.card.frontmatter.domain,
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
  it("strips H1 title and Key Concepts outline from every seed bagu card", () => {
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

  it("provides curated topic-label-only outline hints without leaking answers across all seed cards", () => {
    const forbiddenByFile: Record<string, RegExp[]> = {
      "cuda-memory-hierarchy.md": [/FLOPs\s*\/\s*byte/i, /Registers\s*→/i, /L1\s*\(SRAM\)/i],
      "distributed-ddp-fsdp.md": [/16 bytes\/param/i, /AllReduce/i, /AllGather/i, /ReduceScatter/i],
      "flash-attention.md": [/logsumexp/i, /online softmax/i, /exp\(m_old/i, /SRAM/i],
      "lora-qlora.md": [/W_0\s*\+\s*\(alpha\/r\)/i, /\bNF4\b/i, /double quantization/i, /paged optimizers/i, /\bBF16\b/i],
      "rag-retrieval-rerank.md": [/\bRRF\b/i, /BM25/i, /cross-encoder/i, /bi-encoder/i, /NDCG/i],
      "transformer-kv-cache.md": [/2\s*\*\s*L\s*\*\s*B\s*\*\s*S/i, /compute-bound/i, /memory-bandwidth-bound/i, /prefix caching/i],
    };

    const dir = "content/bagu";
    for (const [file, patterns] of Object.entries(forbiddenByFile)) {
      const parsed = parseCardMarkdown(readFileSync(join(dir, file), "utf8"), `${dir}/${file}`);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      const outlineHint = parsed.snapshotPayload.hints.find((h) => h.tier === "outline");
      expect(outlineHint, `Missing curated outline hint in ${file}`).toBeDefined();
      for (const pattern of patterns) {
        expect(outlineHint!.content, `${file} outline hint leaked ${pattern}`).not.toMatch(pattern);
      }
    }

    // Neutral fallback must never copy study bullets or rubric titles
    expect(formatBaguOutlineHint()).toBe(NEUTRAL_OUTLINE_HINT);
  });

  it("keeps nested subheadings inside the hidden outline and preserves same/higher-rank sections", () => {
    const md = [
      "# Sample Title",
      "",
      "Explain how X works.",
      "",
      "### Key Concepts to Cover",
      "- Dimension A",
      "#### Implementation",
      "- Secret implementation detail",
      "- Dimension B",
      "",
      "### Constraints",
      "Assume single-GPU execution.",
    ].join("\n");

    const parts = extractBaguPromptParts(md);
    expect(parts.openingPrompt).toContain("Explain how X works.");
    expect(parts.openingPrompt).toContain("Assume single-GPU execution.");
    expect(parts.openingPrompt).not.toContain("Dimension A");
    expect(parts.openingPrompt).not.toContain("Implementation");
    expect(parts.openingPrompt).not.toContain("Secret implementation detail");
    expect(parts.outlineItems).toEqual(["Dimension A", "Secret implementation detail", "Dimension B"]);

    // Outline-only body with H1 yields empty openingPrompt so callers fall back properly
    const outlineOnly = ["# Title Only", "", "### Key Concepts to Cover", "- Hidden bullet"].join("\n");
    expect(extractBaguPromptParts(outlineOnly).openingPrompt).toBe("");
  });

  it("distinguishes opening prompt messages from hint messages", () => {
    expect(
      isOpeningPromptMessage({
        role: "examiner",
        metaJson: JSON.stringify({ kind: "opening_prompt", source: "card_prompt" }),
      }),
    ).toBe(true);
    expect(
      isOpeningPromptMessage(
        {
          role: "examiner",
          metaJson: JSON.stringify({ kind: "opening_prompt", source: "follow_up_0" }),
        },
        "card_prompt",
      ),
    ).toBe(false);
    expect(
      isOpeningPromptMessage({
        role: "examiner",
        metaJson: JSON.stringify({ model: "static-card-hint", promptVersion: "card-hint-v1", isFallback: false }),
      }),
    ).toBe(false);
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
    const { card, snapshot } = await seedBaguCardFromFile(repos);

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

  it("records source=follow_up_0 when an outline-only Practice card falls back to follow_up_prompts[0]", async () => {
    const { app, repos } = await setupHarness({
      examiner: {
        async respond() {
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
    const nowIso = "2026-12-28T05:00:00.000Z";
    await repos.skills.upsert({
      id: "systems.outline_only",
      name: "Outline Only",
      domain: "systems",
      description: "",
      createdAt: nowIso,
    });
    const card: CardRecord = {
      id: "bagu.outline_only",
      slug: "outline-only",
      type: "bagu",
      title: "Outline Only Card",
      domain: "systems",
      difficulty: "easy",
      tags: [],
      source: "manual",
      taskKey: "bagu.outline_only",
      contentPath: "content/bagu/outline-only.md",
      contentRevision: 1,
      rubricRevision: 1,
      contentHash: "ch_oo",
      rubricHash: "rh_oo",
      fixturesHash: "fh_oo",
      activeSnapshotDigest: "snap_oo",
      timeBudgetMin: 10,
      skillIds: ["systems.outline_only"],
      cheatsheetRefs: [],
      archivedAt: null,
      compatibilityFlag: false,
      updatedAt: nowIso,
    };
    const snapshot: CardSnapshotRecord = {
      digest: "snap_oo",
      cardId: card.id,
      contentRevision: 1,
      rubricRevision: 1,
      contentHash: "ch_oo",
      rubricHash: "rh_oo",
      fixturesHash: "fh_oo",
      createdAt: nowIso,
      payload: {
        card_id: card.id,
        content_revision: 1,
        rubric_revision: 1,
        type: "bagu",
        title: card.title,
        domain: card.domain,
        difficulty: card.difficulty,
        task_key: card.taskKey,
        skill_ids: card.skillIds,
        prompt_markdown: "# Outline Only Card\n\n### Key Concepts to Cover\n- Hidden bullet",
        starter_code: "",
        solution_code: "",
        fixtures: [],
        rubric: [],
        follow_up_prompts: ["First specific question?", "Second specific question?"],
        cheatsheet_refs: [],
        hints: [],
        time_budget_min: 10,
      },
    };
    await repos.cards.upsert(card);
    await repos.snapshots.insertIfAbsent(snapshot);

    const { session } = await app.startSession({ cardId: card.id, mode: "practice" });
    const detail = await app.getSessionDetail(session.id);
    expect(detail.messages[0]?.content).toBe("First specific question?");
    expect(JSON.parse(detail.messages[0]!.metaJson)).toMatchObject({
      kind: "opening_prompt",
      source: "follow_up_0",
    });

    // Next turn advances to follow_up_prompts[1] instead of repeating follow_up_prompts[0]
    const turn1 = await app.submitAnswer({
      sessionId: session.id,
      expectedVersion: session.version,
      answer: "My answer to the first question.",
    });
    expect(turn1.examinerMessage?.content).toBe("Second specific question?");

    // Neutral fallback outline hint is returned when card has no curated outline hint
    const hintRes = await app.requestHint({
      sessionId: session.id,
      expectedVersion: turn1.session.version,
      tier: "outline",
    });
    expect(hintRes.message?.content).toBe(NEUTRAL_OUTLINE_HINT);
    expect(hintRes.message?.content).not.toContain("Hidden bullet");
  });

  it("serves curated non-spoiling outline hints directly and logs hint_request with tier outline", async () => {
    let llmCalled = false;
    const { app, repos } = await setupHarness({
      examiner: {
        async respond() {
          llmCalled = true;
          throw new Error("Should not call LLM for static bagu outline hint");
        },
      },
    });
    const { card, snapshot } = await seedBaguCardFromFile(repos, "content/bagu/distributed-ddp-fsdp.md");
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
    expect(hintRes.message?.content).toContain("Training memory breakdown");
    expect(hintRes.message?.content).not.toContain("16 bytes/param");
    expect(hintRes.message?.content).not.toMatch(/AllReduce|AllGather|ReduceScatter/i);
    expect(snapshot.payload.follow_up_prompts[0]).toContain("bytes per parameter");

    expect(hintRes.observation?.eventType).toBe("hint_request");
    expect(JSON.parse(hintRes.observation!.payloadJson)).toMatchObject({
      tier: "outline",
      messageId: hintRes.message?.id,
    });

    const detail = await app.getSessionDetail(session.id);
    expect(detail.observations.some((o) => o.eventType === "hint_request")).toBe(true);
  });

  it("keeps the checklist locked through unanswered follow-ups and unlocks after the final answer", async () => {
    const { app, repos } = await setupHarness({
      examiner: {
        async respond() {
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
    const { card, snapshot } = await seedBaguCardFromFile(repos);
    const { session } = await app.startSession({ cardId: card.id, mode: "practice" });

    // Turn 1: answer card overview -> DRILL_DOWN with follow_up_prompts[0], checklist locked
    const turn1 = await app.submitAnswer({
      sessionId: session.id,
      expectedVersion: session.version,
      answer: "FlashAttention fuses QK^T, softmax, and PV in SRAM to reduce HBM traffic.",
    });
    expect(turn1.session.stage).toBe("DRILL_DOWN");
    expect(turn1.examinerMessage?.content).toBe(snapshot.payload.follow_up_prompts[0]);
    expect(canExpandBaguChecklist("practice", turn1.session.stage)).toBe(false);

    // Turn 2: answer follow_up_prompts[0] -> STILL DRILL_DOWN with follow_up_prompts[1], checklist STILL locked
    const turn2 = await app.submitAnswer({
      sessionId: session.id,
      expectedVersion: turn1.session.version,
      answer: "It reduces HBM traffic rather than FLOPs.",
    });
    expect(turn2.session.stage).toBe("DRILL_DOWN");
    expect(turn2.examinerMessage?.content).toBe(snapshot.payload.follow_up_prompts[1]);
    expect(canExpandBaguChecklist("practice", turn2.session.stage)).toBe(false);

    // Turn 3: answer follow_up_prompts[1] -> CHECKLIST_DIFF with no new unanswered question, checklist unlocked
    const turn3 = await app.submitAnswer({
      sessionId: session.id,
      expectedVersion: turn2.session.version,
      answer: "Track running max m and denominator l, rescaling previous accumulator by exp(m_old - m_new).",
    });
    expect(turn3.session.stage).toBe("CHECKLIST_DIFF");
    expect(turn3.examinerMessage).toBeNull();
    expect(canExpandBaguChecklist("practice", turn3.session.stage)).toBe(true);
  });
});
