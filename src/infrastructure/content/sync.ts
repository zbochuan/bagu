// @see doc/subsystems/content-and-cards.md
import path from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import type { SyncErrorItem, SyncReport } from "../../core/contracts/card";
import { planSyncDiff } from "../../core/content/planner";
import type { BaguDb } from "../db/client";
import {
  cardSkills,
  cardSnapshots,
  cards,
  fsrsStates,
  reviewItems,
  skills,
  syncMeta,
} from "../db/schema";
import { computeContentFingerprint, scanContentDirectory } from "./scanner";

import { loadExistingCards, loadExistingSnapshotMeta } from "./existing-content";

export const DEFAULT_SCHEDULER_VERSION = "ts-fsrs@6.0.1";

export interface SyncContentOptions {
  contentRoot?: string;
  confirmEmptyArchive?: boolean;
  schedulerVersion?: string;
  nowIso?: string;
  maxRetries?: number;
}

function defaultReviewItemIdForCard(cardId: string): string {
  return `ri_card_${cardId}`;
}

function failureReport(
  errors: SyncErrorItem[],
  syncedAt: string,
): SyncReport {
  return {
    ok: false,
    added: 0,
    updated: 0,
    moved: 0,
    archived: 0,
    restored: 0,
    unchanged: 0,
    compatibilityFlagged: 0,
    errors,
    syncedAt,
  };
}

export async function syncContentDirectory(
  db: BaguDb,
  options: SyncContentOptions = {},
): Promise<SyncReport> {
  const contentRoot =
    options.contentRoot ?? path.join(process.cwd(), "content");
  const nowIso = options.nowIso ?? new Date().toISOString();
  const schedulerVersion =
    options.schedulerVersion ?? DEFAULT_SCHEDULER_VERSION;
  const maxRetries = options.maxRetries ?? 2;

  let scan = scanContentDirectory(contentRoot);
  let attempt = 0;

  // ADR-0008 §2: detect changes during scan and retry before committing.
  while (attempt < maxRetries) {
    const afterFingerprint = computeContentFingerprint(contentRoot);
    if (afterFingerprint === scan.fingerprint) {
      break;
    }
    attempt += 1;
    scan = scanContentDirectory(contentRoot);
  }

  const finalFingerprint = computeContentFingerprint(contentRoot);
  if (finalFingerprint !== scan.fingerprint) {
    return failureReport(
      [
        {
          path: ".",
          code: "CONCURRENT_CHANGE",
          message:
            "Content files changed repeatedly during scan; aborting sync to preserve index consistency.",
        },
      ],
      nowIso,
    );
  }

  if (!scan.ok) {
    return failureReport(scan.errors, nowIso);
  }

  const [existingCards, existingSnapshots] = await Promise.all([
    loadExistingCards(db),
    loadExistingSnapshotMeta(db),
  ]);

  const diffResult = planSyncDiff({
    parsedCards: scan.cards,
    existingCards,
    existingSnapshots,
    confirmEmptyArchive: options.confirmEmptyArchive,
  });

  if (!diffResult.ok) {
    return failureReport(diffResult.errors, nowIso);
  }

  const { plan } = diffResult;
  const hasMutations =
    plan.toAdd.length > 0 ||
    plan.toUpdate.length > 0 ||
    plan.toMove.length > 0 ||
    plan.toRestore.length > 0 ||
    plan.toArchive.length > 0;

  let compatibilityFlagged = 0;

  // Single SQLite transaction (ADR-0008 §2)
  await db.transaction(async (tx) => {
    // Upsert referenced skills without clobbering user-edited names/descriptions.
    for (const skill of plan.skillsToUpsert) {
      await tx
        .insert(skills)
        .values({
          id: skill.id,
          name: skill.name,
          domain: skill.domain,
          description: skill.description,
          createdAt: nowIso,
        })
        .onConflictDoNothing({ target: skills.id });
    }

    // 1. Added cards
    for (const item of plan.toAdd) {
      const fm = item.card.frontmatter;
      await tx.insert(cards).values({
        id: fm.card_id,
        slug: fm.slug,
        type: fm.type,
        title: fm.title,
        domain: fm.domain,
        difficulty: fm.difficulty,
        tagsJson: JSON.stringify(fm.tags),
        source: fm.source,
        taskKey: fm.task_key,
        contentPath: item.card.contentPath,
        contentRevision: fm.content_revision,
        rubricRevision: fm.rubric_revision,
        contentHash: item.card.contentHash,
        rubricHash: item.card.rubricHash,
        fixturesHash: item.card.fixturesHash,
        activeSnapshotDigest: item.card.snapshotDigest,
        timeBudgetMin: fm.time_budget_min,
        cheatsheetRefsJson: JSON.stringify(fm.cheatsheet_refs),
        archivedAt: null,
        compatibilityFlag: false,
        updatedAt: nowIso,
      });

      const uniqueSkillIds = [...new Set(fm.skill_ids)];
      if (uniqueSkillIds.length > 0) {
        await tx.insert(cardSkills).values(
          uniqueSkillIds.map((skillId) => ({
            cardId: fm.card_id,
            skillId,
          })),
        );
      }

      await tx
        .insert(cardSnapshots)
        .values({
          digest: item.card.snapshotDigest,
          cardId: fm.card_id,
          contentRevision: fm.content_revision,
          rubricRevision: fm.rubric_revision,
          contentHash: item.card.contentHash,
          rubricHash: item.card.rubricHash,
          fixturesHash: item.card.fixturesHash,
          payloadJson: JSON.stringify(item.snapshotPayload),
          createdAt: nowIso,
        })
        .onConflictDoNothing({ target: cardSnapshots.digest });

      const riId = defaultReviewItemIdForCard(fm.card_id);
      await tx
        .insert(reviewItems)
        .values({
          id: riId,
          cardId: fm.card_id,
          skillId: uniqueSkillIds[0] ?? null,
          taskKey: fm.task_key,
          targetType: "card",
          prompt: fm.title,
          successCondition:
            fm.rubric.length > 0
              ? `Satisfy required rubric criteria for ${fm.title}`
              : `Pass all fixtures for ${fm.title}`,
          compatibleSnapshotDigest: item.card.snapshotDigest,
          status: "active",
          version: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
        })
        .onConflictDoNothing({ target: reviewItems.id });

      await tx
        .insert(fsrsStates)
        .values({
          reviewItemId: riId,
          state: "new",
          due: nowIso,
          stability: 0,
          difficulty: 0,
          elapsedDays: 0,
          scheduledDays: 0,
          learningSteps: 0,
          reps: 0,
          lapses: 0,
          lastReview: null,
          schedulerVersion,
          schedulerConfigJson: "{}",
          version: 1,
          updatedAt: nowIso,
        })
        .onConflictDoNothing({ target: fsrsStates.reviewItemId });
    }

    // 2. Moved/renamed cards (preserve review_items, fsrs_states, history!)
    for (const item of plan.toMove) {
      const fm = item.card.frontmatter;
      await tx
        .update(cards)
        .set({
          contentPath: item.card.contentPath,
          slug: fm.slug,
          updatedAt: nowIso,
        })
        .where(eq(cards.id, fm.card_id));
    }

    // 3. Updated cards (insert immutable snapshot, preserve old snapshots)
    for (const item of plan.toUpdate) {
      const fm = item.card.frontmatter;
      const newlyFlagged =
        item.compatibilityFlag && !item.previous?.compatibilityFlag;
      if (newlyFlagged) {
        compatibilityFlagged += 1;
      }

      await tx
        .insert(cardSnapshots)
        .values({
          digest: item.card.snapshotDigest,
          cardId: fm.card_id,
          contentRevision: fm.content_revision,
          rubricRevision: fm.rubric_revision,
          contentHash: item.card.contentHash,
          rubricHash: item.card.rubricHash,
          fixturesHash: item.card.fixturesHash,
          payloadJson: JSON.stringify(item.snapshotPayload),
          createdAt: nowIso,
        })
        .onConflictDoNothing({ target: cardSnapshots.digest });

      await tx
        .update(cards)
        .set({
          slug: fm.slug,
          type: fm.type,
          title: fm.title,
          domain: fm.domain,
          difficulty: fm.difficulty,
          tagsJson: JSON.stringify(fm.tags),
          source: fm.source,
          taskKey: fm.task_key,
          contentPath: item.card.contentPath,
          contentRevision: fm.content_revision,
          rubricRevision: fm.rubric_revision,
          contentHash: item.card.contentHash,
          rubricHash: item.card.rubricHash,
          fixturesHash: item.card.fixturesHash,
          activeSnapshotDigest: item.card.snapshotDigest,
          timeBudgetMin: fm.time_budget_min,
          cheatsheetRefsJson: JSON.stringify(fm.cheatsheet_refs),
          compatibilityFlag: item.compatibilityFlag,
          updatedAt: nowIso,
        })
        .where(eq(cards.id, fm.card_id));

      await tx.delete(cardSkills).where(eq(cardSkills.cardId, fm.card_id));
      const uniqueSkillIds = [...new Set(fm.skill_ids)];
      if (uniqueSkillIds.length > 0) {
        await tx.insert(cardSkills).values(
          uniqueSkillIds.map((skillId) => ({
            cardId: fm.card_id,
            skillId,
          })),
        );
      }

      // ADR-0008 §2: flag & suspend affected review items when skill/task_key changes.
      if (newlyFlagged) {
        await tx
          .update(reviewItems)
          .set({ status: "suspended", updatedAt: nowIso })
          .where(
            and(
              eq(reviewItems.cardId, fm.card_id),
              eq(reviewItems.status, "active"),
            ),
          );
      }
    }

    // 4. Restored cards (clear archived_at, resume compatible suspended items)
    for (const item of plan.toRestore) {
      const fm = item.card.frontmatter;
      const newlyFlagged =
        item.compatibilityFlag && !item.previous?.compatibilityFlag;
      if (newlyFlagged) {
        compatibilityFlagged += 1;
      }

      await tx
        .insert(cardSnapshots)
        .values({
          digest: item.card.snapshotDigest,
          cardId: fm.card_id,
          contentRevision: fm.content_revision,
          rubricRevision: fm.rubric_revision,
          contentHash: item.card.contentHash,
          rubricHash: item.card.rubricHash,
          fixturesHash: item.card.fixturesHash,
          payloadJson: JSON.stringify(item.snapshotPayload),
          createdAt: nowIso,
        })
        .onConflictDoNothing({ target: cardSnapshots.digest });

      await tx
        .update(cards)
        .set({
          slug: fm.slug,
          type: fm.type,
          title: fm.title,
          domain: fm.domain,
          difficulty: fm.difficulty,
          tagsJson: JSON.stringify(fm.tags),
          source: fm.source,
          taskKey: fm.task_key,
          contentPath: item.card.contentPath,
          contentRevision: fm.content_revision,
          rubricRevision: fm.rubric_revision,
          contentHash: item.card.contentHash,
          rubricHash: item.card.rubricHash,
          fixturesHash: item.card.fixturesHash,
          activeSnapshotDigest: item.card.snapshotDigest,
          timeBudgetMin: fm.time_budget_min,
          cheatsheetRefsJson: JSON.stringify(fm.cheatsheet_refs),
          archivedAt: null,
          compatibilityFlag: item.compatibilityFlag,
          updatedAt: nowIso,
        })
        .where(eq(cards.id, fm.card_id));

      await tx.delete(cardSkills).where(eq(cardSkills.cardId, fm.card_id));
      const uniqueSkillIds = [...new Set(fm.skill_ids)];
      if (uniqueSkillIds.length > 0) {
        await tx.insert(cardSkills).values(
          uniqueSkillIds.map((skillId) => ({
            cardId: fm.card_id,
            skillId,
          })),
        );
      }

      if (!item.compatibilityFlag) {
        await tx
          .update(reviewItems)
          .set({ status: "active", updatedAt: nowIso })
          .where(
            and(
              eq(reviewItems.cardId, fm.card_id),
              eq(reviewItems.status, "suspended"),
            ),
          );
      }
    }

    // 5. Archived cards (soft archive only; never cascade-delete history!)
    if (plan.toArchive.length > 0) {
      const archiveIds = plan.toArchive.map((c) => c.id);
      await tx
        .update(cards)
        .set({ archivedAt: nowIso, updatedAt: nowIso })
        .where(inArray(cards.id, archiveIds));

      await tx
        .update(reviewItems)
        .set({ status: "suspended", updatedAt: nowIso })
        .where(
          and(
            inArray(reviewItems.cardId, archiveIds),
            eq(reviewItems.status, "active"),
          ),
        );
    }

    // Update sync metadata on changes or first sync.
    if (hasMutations || existingCards.length === 0) {
      const entries = [
        { key: "last_sync_at", value: nowIso },
        { key: "last_manifest_hash", value: plan.manifestHash },
        { key: "last_card_count", value: String(scan.cards.length) },
        { key: "last_cheatsheet_count", value: String(scan.cheatsheets.length) },
      ];
      for (const entry of entries) {
        await tx
          .insert(syncMeta)
          .values({
            key: entry.key,
            value: entry.value,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: syncMeta.key,
            set: { value: entry.value, updatedAt: nowIso },
          });
      }
    }
  });

  return {
    ok: true,
    added: plan.toAdd.length,
    updated: plan.toUpdate.length,
    moved: plan.toMove.length,
    archived: plan.toArchive.length,
    restored: plan.toRestore.length,
    unchanged: plan.unchanged.length,
    compatibilityFlagged,
    errors: [],
    syncedAt: nowIso,
    manifestHash: plan.manifestHash,
  };
}
