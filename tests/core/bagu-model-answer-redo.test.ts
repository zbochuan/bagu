import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adaptSessionDetail, sessionSnapshot } from "@/app/api/_lib/adapters";
import { parseCardMarkdown } from "@/core/content";
import {
  BaguReferenceAnswerSchema,
  type CardRecord,
  type CardSnapshotRecord,
} from "@/core/contracts";
import {
  canRevealReferenceAnswer,
  shouldOfferRedoSession,
} from "@/core/session";
import { setupHarness } from "./harness";

const BAGU_DIR = "content/bagu";
const UI_OPTS = {
  privacyPolicy: "local_only" as const,
  vimEnabled: false,
  cheatsheets: [],
};

async function seedBaguCardFromDisk(
  repos: Awaited<ReturnType<typeof setupHarness>>["repos"],
  filename = "flash-attention.md",
) {
  const nowIso = "2026-12-28T05:00:00.000Z";
  const path = `${BAGU_DIR}/${filename}`;
  const raw = readFileSync(path, "utf8");
  const parsed = parseCardMarkdown(raw, path);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error(`Failed to parse ${path}`);

  for (const skillId of parsed.card.frontmatter.skill_ids) {
    await repos.skills.upsert({
      id: skillId,
      name: skillId,
      domain: parsed.card.frontmatter.domain,
      description: "",
      createdAt: nowIso,
    });
  }
  for (const criterion of parsed.card.frontmatter.rubric) {
    await repos.skills.upsert({
      id: criterion.skill_id,
      name: criterion.skill_id,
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

describe("bagu reference_answer schema and seed cards", () => {
  it("parses all 6 seed bagu cards with complete structured model answers", () => {
    const files = readdirSync(BAGU_DIR)
      .filter((f) => f.endsWith(".md"))
      .sort();
    expect(files).toHaveLength(6);

    for (const file of files) {
      const contentPath = `${BAGU_DIR}/${file}`;
      const parsed = parseCardMarkdown(readFileSync(join(BAGU_DIR, file), "utf8"), contentPath);
      expect(parsed.ok, `Expected ${file} to parse cleanly`).toBe(true);
      if (!parsed.ok) continue;

      expect(parsed.card.frontmatter.content_revision).toBeGreaterThanOrEqual(2);
      const ref = parsed.snapshotPayload.reference_answer;
      expect(ref, `Missing reference_answer in ${file}`).toBeDefined();
      expect(ref!.intuition.length).toBeGreaterThan(20);
      expect(ref!.diagram?.trim().length).toBeGreaterThan(20);
      expect(["ascii", "mermaid"]).toContain(ref!.diagram_format);
      expect(ref!.spoken_script.conclusion.length).toBeGreaterThan(20);
      expect(ref!.spoken_script.mechanism.length).toBeGreaterThan(40);
      expect(ref!.spoken_script.tradeoffs.length).toBeGreaterThan(30);
      expect(ref!.pitfalls.length).toBeGreaterThanOrEqual(2);
      for (const p of ref!.pitfalls) {
        expect(p.pitfall.length).toBeGreaterThan(5);
        expect(p.better.length).toBeGreaterThan(5);
      }
    }
  });

  it("keeps cards without reference_answer backward compatible and validates strict schema", () => {
    const legacyMd = [
      "---",
      "card_id: bagu.legacy_sample",
      "slug: legacy-sample",
      "type: bagu",
      "title: Legacy Bagu Card",
      "domain: systems",
      "difficulty: easy",
      "content_revision: 1",
      "rubric_revision: 1",
      "skill_ids: [systems.basics]",
      "task_key: bagu.legacy_sample",
      "---",
      "# Legacy Bagu Card",
      "",
      "Explain basics.",
    ].join("\n");

    const parsed = parseCardMarkdown(legacyMd, "content/bagu/legacy-sample.md");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.snapshotPayload.reference_answer).toBeUndefined();
      expect("reference_answer" in parsed.snapshotPayload).toBe(false);
    }

    expect(
      BaguReferenceAnswerSchema.safeParse({
        intuition: "ok",
        spoken_script: { conclusion: "c", mechanism: "m" },
      }).success,
    ).toBe(false);

    expect(
      BaguReferenceAnswerSchema.safeParse({
        intuition: "ok",
        diagram_format: "svg",
        spoken_script: { conclusion: "c", mechanism: "m", tradeoffs: "t" },
      }).success,
    ).toBe(false);

    expect(
      BaguReferenceAnswerSchema.safeParse({
        intuition: "ok",
        spoken_script: { conclusion: "c", mechanism: "m", tradeoffs: "t" },
        extra_field: true,
      }).success,
    ).toBe(false);
  });
});

describe("reference answer visibility and hypercorrection redo rules", () => {
  it("evaluates canRevealReferenceAnswer correctly across modes and stages", () => {
    expect(canRevealReferenceAnswer("bagu", "learning", "PROMPT", null)).toBe(true);
    expect(canRevealReferenceAnswer("bagu", "practice", "PROMPT", null)).toBe(false);
    expect(canRevealReferenceAnswer("bagu", "practice", "DRILL_DOWN", null)).toBe(false);
    expect(canRevealReferenceAnswer("bagu", "practice", "PAUSED", null, "DRILL_DOWN")).toBe(false);
    expect(canRevealReferenceAnswer("bagu", "practice", "CHECKLIST_DIFF", null)).toBe(true);
    expect(canRevealReferenceAnswer("bagu", "practice", "GUIDED_REVIEW", "gave_up")).toBe(true);
    expect(canRevealReferenceAnswer("bagu", "practice", "DEBRIEF", null)).toBe(true);
    expect(canRevealReferenceAnswer("bagu", "practice", "COMPLETED", null)).toBe(true);
    expect(canRevealReferenceAnswer("bagu", "practice", "PAUSED", null, "CHECKLIST_DIFF")).toBe(true);
    expect(canRevealReferenceAnswer("ai_coding", "practice", "CODING", null)).toBe(false);
    expect(canRevealReferenceAnswer("ai_coding", "practice", "DEBRIEF", null)).toBe(true);
  });

  it("evaluates shouldOfferRedoSession strictly for practice gaps and give-up", () => {
    expect(
      shouldOfferRedoSession({
        mode: "learning",
        stage: "GUIDED_REVIEW",
        endReason: "gave_up",
        solutionExposed: true,
        assessments: [{ verdict: "fail" }],
      }),
    ).toBe(false);

    expect(
      shouldOfferRedoSession({
        mode: "practice",
        stage: "PROMPT",
        endReason: null,
        solutionExposed: false,
        assessments: [],
      }),
    ).toBe(false);

    expect(
      shouldOfferRedoSession({
        mode: "practice",
        stage: "GUIDED_REVIEW",
        endReason: "gave_up",
        solutionExposed: true,
        assessments: [],
      }),
    ).toBe(true);

    expect(
      shouldOfferRedoSession({
        mode: "practice",
        stage: "DEBRIEF",
        endReason: null,
        solutionExposed: false,
        assessments: [{ verdict: "pass" }, { verdict: "partial" }],
      }),
    ).toBe(true);

    expect(
      shouldOfferRedoSession({
        mode: "practice",
        stage: "COMPLETED",
        endReason: "submitted",
        solutionExposed: false,
        assessments: [{ verdict: "fail" }],
      }),
    ).toBe(true);

    expect(
      shouldOfferRedoSession({
        mode: "practice",
        stage: "COMPLETED",
        endReason: "submitted",
        solutionExposed: false,
        assessments: [{ verdict: "pass" }],
      }),
    ).toBe(false);
  });

  it("links learning -> blind practice -> give-up -> hidden redo via parentSessionId with server-side redaction", async () => {
    const { app, repos } = await setupHarness();
    const { card, snapshot } = await seedBaguCardFromDisk(repos, "flash-attention.md");
    expect(snapshot.payload.reference_answer).toBeDefined();

    // 1. Learning mode exposes reference answer immediately
    const learning = await app.startSession({ cardId: card.id, mode: "learning" });
    const learningView = adaptSessionDetail(await app.getSessionDetail(learning.session.id), UI_OPTS)!;
    expect(learningView.snapshot.payload.reference_answer).toEqual(snapshot.payload.reference_answer);

    // 2. Close Reference -> Start Blind Practice (linked via parentSessionId)
    const blindPractice = await app.startSession({
      cardId: card.id,
      mode: "practice",
      parentSessionId: learning.session.id,
      reviewItemId: learning.session.reviewItemId,
    });
    expect(blindPractice.session.parentSessionId).toBe(learning.session.id);
    expect(blindPractice.session.solutionExposed).toBe(false);
    expect(
      sessionSnapshot(blindPractice.session, blindPractice.snapshot).payload.reference_answer,
    ).toBeUndefined();
    const blindDetail = adaptSessionDetail(
      await app.getSessionDetail(blindPractice.session.id),
      UI_OPTS,
    )!;
    expect(blindDetail.snapshot.payload.reference_answer).toBeUndefined();

    // 3. Give up -> reference answer revealed and redo eligible
    await app.giveUp({ sessionId: blindPractice.session.id });
    const revealedDetail = adaptSessionDetail(
      await app.getSessionDetail(blindPractice.session.id),
      UI_OPTS,
    )!;
    expect(revealedDetail.snapshot.payload.reference_answer).toEqual(
      snapshot.payload.reference_answer,
    );
    expect(
      shouldOfferRedoSession({
        mode: revealedDetail.session.mode,
        stage: revealedDetail.session.stage,
        endReason: revealedDetail.session.endReason,
        solutionExposed: revealedDetail.session.solutionExposed,
        assessments: revealedDetail.assessments,
      }),
    ).toBe(true);

    // 4. Hide Answer · Redo Now -> linked retry hides reference answer again
    const redo = await app.startSession({
      cardId: card.id,
      mode: "practice",
      parentSessionId: blindPractice.session.id,
      reviewItemId: blindPractice.session.reviewItemId,
    });
    expect(redo.session.parentSessionId).toBe(blindPractice.session.id);
    expect(redo.session.solutionExposed).toBe(false);
    const redoDetail = adaptSessionDetail(await app.getSessionDetail(redo.session.id), UI_OPTS)!;
    expect(redoDetail.snapshot.payload.reference_answer).toBeUndefined();
    // Original stored snapshot remains untouched
    expect(snapshot.payload.reference_answer).toBeDefined();
  });
});
