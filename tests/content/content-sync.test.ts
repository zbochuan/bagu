import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  cardSnapshots,
  cards,
  fsrsStates,
  reviewItems,
  sessions,
} from "@/infrastructure/db/schema";
import {
  resolveActiveCardSnapshot,
  resolveCardSnapshot,
  syncContentDirectory,
} from "@/infrastructure/content";

import { setupEnv, makeCardMarkdown } from "./sync-fixtures";

describe("Content Sync Engine (ADR-0008)", () => {
  it("syncs cards idempotently without bumping revisions or rewriting snapshots", async () => {
    const { contentRoot, handle } = await setupEnv();
    fs.writeFileSync(
      path.join(contentRoot, "ai-coding", "self-attention.md"),
      makeCardMarkdown({}),
    );

    const first = await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T05:00:00.000Z",
    });
    expect(first.ok).toBe(true);
    expect(first.added).toBe(1);

    const cardBefore = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    const snapsBefore = await handle.db.select().from(cardSnapshots);
    expect(snapsBefore).toHaveLength(1);

    const second = await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T06:00:00.000Z",
    });
    expect(second.ok).toBe(true);
    expect(second.added).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.moved).toBe(0);
    expect(second.archived).toBe(0);
    expect(second.restored).toBe(0);
    expect(second.unchanged).toBe(1);

    const cardAfter = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    const snapsAfter = await handle.db.select().from(cardSnapshots);
    expect(cardAfter.updatedAt).toBe(cardBefore.updatedAt);
    expect(cardAfter.activeSnapshotDigest).toBe(cardBefore.activeSnapshotDigest);
    expect(snapsAfter).toHaveLength(1);
  });

  it("renaming/moving a file updates content_path & slug while preserving review_items, fsrs_states due date, and sessions", async () => {
    const { contentRoot, handle } = await setupEnv();
    const oldFile = path.join(contentRoot, "ai-coding", "self-attention.md");
    fs.writeFileSync(oldFile, makeCardMarkdown({ slug: "self-attention" }));

    await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T05:00:00.000Z",
    });

    const card = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    const ri = (
      await handle.db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.cardId, "attention.self"))
    )[0]!;

    // Customize due date & insert a historical session
    const customDue = "2027-01-15T12:00:00.000Z";
    await handle.db
      .update(fsrsStates)
      .set({ due: customDue, reps: 3, stability: 12.5 })
      .where(eq(fsrsStates.reviewItemId, ri.id));

    await handle.db.insert(sessions).values({
      id: "sess_move_1",
      cardId: "attention.self",
      snapshotDigest: card.activeSnapshotDigest,
      reviewItemId: ri.id,
      parentSessionId: null,
      mode: "practice",
      strictness: "standard",
      assistLevel: "L2",
      stage: "COMPLETED",
      pausedFromStage: null,
      endReason: "ac",
      version: 1,
      draftCode: "",
      draftAnswer: "",
      solutionExposed: false,
      pendingOperationId: null,
      elapsedSeconds: 300,
      aiSuggestedRating: "good",
      userFinalRating: "good",
      debriefSummaryJson: null,
      startedAt: "2026-12-28T05:00:00.000Z",
      endedAt: "2026-12-28T05:05:00.000Z",
      updatedAt: "2026-12-28T05:05:00.000Z",
    });

    // Move & rename file with same card_id
    fs.unlinkSync(oldFile);
    const newDir = path.join(contentRoot, "ai-coding", "transformers");
    fs.mkdirSync(newDir, { recursive: true });
    fs.writeFileSync(
      path.join(newDir, "sdpa-v2.md"),
      makeCardMarkdown({ slug: "sdpa-v2" }),
    );

    const movedReport = await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T07:00:00.000Z",
    });
    expect(movedReport.ok).toBe(true);
    expect(movedReport.moved).toBe(1);
    expect(movedReport.archived).toBe(0);
    expect(movedReport.added).toBe(0);

    const updatedCard = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    expect(updatedCard.contentPath).toBe("ai-coding/transformers/sdpa-v2.md");
    expect(updatedCard.slug).toBe("sdpa-v2");
    expect(updatedCard.activeSnapshotDigest).toBe(card.activeSnapshotDigest);

    const preservedFsrs = (
      await handle.db
        .select()
        .from(fsrsStates)
        .where(eq(fsrsStates.reviewItemId, ri.id))
    )[0]!;
    expect(preservedFsrs.due).toBe(customDue);
    expect(preservedFsrs.reps).toBe(3);

    const preservedSessions = await handle.db
      .select()
      .from(sessions)
      .where(eq(sessions.id, "sess_move_1"));
    expect(preservedSessions).toHaveLength(1);
  });

  it("soft-archives deleted cards without deleting history and restores them cleanly", async () => {
    const { contentRoot, handle } = await setupEnv();
    const fileA = path.join(contentRoot, "ai-coding", "self-attention.md");
    const fileB = path.join(contentRoot, "bagu", "kv-cache.md");
    const contentA = makeCardMarkdown({ cardId: "attention.self", slug: "self-attention" });
    fs.writeFileSync(fileA, contentA);
    fs.writeFileSync(
      fileB,
      makeCardMarkdown({ cardId: "bagu.kv_cache", slug: "kv-cache", type: "bagu" }),
    );

    await syncContentDirectory(handle.db, { contentRoot, nowIso: "2026-12-28T05:00:00.000Z" });
    const cardA = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    await handle.db.insert(sessions).values({
      id: "sess_archive_1",
      cardId: "attention.self",
      snapshotDigest: cardA.activeSnapshotDigest,
      reviewItemId: "ri_card_attention.self",
      parentSessionId: null,
      mode: "practice",
      strictness: "standard",
      assistLevel: "L2",
      stage: "COMPLETED",
      pausedFromStage: null,
      endReason: "ac",
      version: 1,
      draftCode: "",
      draftAnswer: "",
      solutionExposed: false,
      pendingOperationId: null,
      elapsedSeconds: 180,
      aiSuggestedRating: "good",
      userFinalRating: "good",
      debriefSummaryJson: null,
      startedAt: "2026-12-28T05:00:00.000Z",
      endedAt: "2026-12-28T05:03:00.000Z",
      updatedAt: "2026-12-28T05:03:00.000Z",
    });

    // Delete file A
    fs.unlinkSync(fileA);
    const archivedReport = await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T06:00:00.000Z",
    });
    expect(archivedReport.ok).toBe(true);
    expect(archivedReport.archived).toBe(1);

    const archivedCard = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    expect(archivedCard.archivedAt).toBe("2026-12-28T06:00:00.000Z");

    const suspendedRi = (
      await handle.db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.id, "ri_card_attention.self"))
    )[0]!;
    expect(suspendedRi.status).toBe("suspended");

    // History untouched!
    expect(
      await handle.db.select().from(sessions).where(eq(sessions.id, "sess_archive_1")),
    ).toHaveLength(1);

    // Restore file A
    fs.writeFileSync(fileA, contentA);
    const restoredReport = await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T07:00:00.000Z",
    });
    expect(restoredReport.ok).toBe(true);
    expect(restoredReport.restored).toBe(1);

    const restoredCard = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    expect(restoredCard.archivedAt).toBeNull();

    const resumedRi = (
      await handle.db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.id, "ri_card_attention.self"))
    )[0]!;
    expect(resumedRi.status).toBe("active");
  });

  it("pins old snapshot mid-session when rubric revision is bumped", async () => {
    const { contentRoot, handle } = await setupEnv();
    const cardPath = path.join(contentRoot, "ai-coding", "self-attention.md");
    fs.writeFileSync(
      cardPath,
      makeCardMarkdown({
        rubricRevision: 1,
        rubricCriteria: ["Original scaling criterion."],
      }),
    );
    await syncContentDirectory(handle.db, { contentRoot, nowIso: "2026-12-28T05:00:00.000Z" });

    const snapV1 = await resolveActiveCardSnapshot(handle.db, "attention.self");
    expect(snapV1).not.toBeNull();

    // Start an active session pinning v1
    await handle.db.insert(sessions).values({
      id: "sess_mid_rubric",
      cardId: "attention.self",
      snapshotDigest: snapV1!.digest,
      reviewItemId: "ri_card_attention.self",
      parentSessionId: null,
      mode: "practice",
      strictness: "standard",
      assistLevel: "L2",
      stage: "CODING",
      pausedFromStage: null,
      endReason: null,
      version: 1,
      draftCode: "",
      draftAnswer: "",
      solutionExposed: false,
      pendingOperationId: null,
      elapsedSeconds: 45,
      aiSuggestedRating: null,
      userFinalRating: null,
      debriefSummaryJson: null,
      startedAt: "2026-12-28T05:01:00.000Z",
      endedAt: null,
      updatedAt: "2026-12-28T05:01:00.000Z",
    });

    // Author updates rubric and bumps rubric_revision to 2
    fs.writeFileSync(
      cardPath,
      makeCardMarkdown({
        rubricRevision: 2,
        rubricCriteria: ["Updated scaling criterion with softmax saturation."],
      }),
    );
    const updateReport = await syncContentDirectory(handle.db, {
      contentRoot,
      nowIso: "2026-12-28T05:10:00.000Z",
    });
    expect(updateReport.ok).toBe(true);
    expect(updateReport.updated).toBe(1);

    const snapV2 = await resolveActiveCardSnapshot(handle.db, "attention.self");
    expect(snapV2).not.toBeNull();
    expect(snapV2!.digest).not.toBe(snapV1!.digest);
    expect(snapV2!.rubricRevision).toBe(2);

    // Pinned session still resolves v1 verbatim!
    const sess = (
      await handle.db.select().from(sessions).where(eq(sessions.id, "sess_mid_rubric"))
    )[0]!;
    const pinnedSnap = await resolveCardSnapshot(handle.db, sess.snapshotDigest);
    expect(pinnedSnap!.rubricRevision).toBe(1);
    expect(pinnedSnap!.payload.rubric[0]!.criteria).toEqual([
      "Original scaling criterion.",
    ]);
  });

  it("flags REVISION_CONFLICT when revision number is reused with changed digest", async () => {
    const { contentRoot, handle } = await setupEnv();
    const cardPath = path.join(contentRoot, "ai-coding", "self-attention.md");
    fs.writeFileSync(
      cardPath,
      makeCardMarkdown({
        contentRevision: 1,
        rubricRevision: 1,
        rubricCriteria: ["Original criterion."],
      }),
    );
    await syncContentDirectory(handle.db, { contentRoot });
    const origSnap = await resolveActiveCardSnapshot(handle.db, "attention.self");

    // Mutate rubric WITHOUT bumping rubric_revision
    fs.writeFileSync(
      cardPath,
      makeCardMarkdown({
        contentRevision: 1,
        rubricRevision: 1,
        rubricCriteria: ["Silently mutated criterion!"],
      }),
    );
    const conflictReport = await syncContentDirectory(handle.db, { contentRoot });
    expect(conflictReport.ok).toBe(false);
    expect(conflictReport.errors.some((e) => e.code === "REVISION_CONFLICT")).toBe(
      true,
    );

    const stillOrig = await resolveActiveCardSnapshot(handle.db, "attention.self");
    expect(stillOrig!.digest).toBe(origSnap!.digest);
  });

  it("flags compatibility_flag and suspends active review items when skill_ids or task_key change", async () => {
    const { contentRoot, handle } = await setupEnv();
    const cardPath = path.join(contentRoot, "ai-coding", "self-attention.md");
    fs.writeFileSync(
      cardPath,
      makeCardMarkdown({
        contentRevision: 1,
        rubricRevision: 1,
        skillIds: ["attention.scaling"],
      }),
    );
    await syncContentDirectory(handle.db, { contentRoot });

    fs.writeFileSync(
      cardPath,
      makeCardMarkdown({
        contentRevision: 1,
        rubricRevision: 2,
        skillIds: ["attention.scaling", "tensor.mask_broadcast"],
      }),
    );
    const report = await syncContentDirectory(handle.db, { contentRoot });
    expect(report.ok).toBe(true);
    expect(report.compatibilityFlagged).toBe(1);

    const card = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    expect(card.compatibilityFlag).toBe(true);

    const ri = (
      await handle.db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.id, "ri_card_attention.self"))
    )[0]!;
    expect(ri.status).toBe("suspended");
  });
});
