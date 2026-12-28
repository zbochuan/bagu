import type {
  CardRecord,
  CardSnapshotPayload,
  ParsedCard,
  SyncErrorItem,
} from "../contracts/card";
import { computeManifestHash } from "./hash";
import { formatSkillName } from "./validation";

export interface ExistingSnapshotMeta {
  digest: string;
  cardId: string;
  contentRevision: number;
  rubricRevision: number;
  contentHash: string;
  rubricHash: string;
  fixturesHash: string;
}

export interface PlannedCardChange {
  card: ParsedCard;
  snapshotPayload: CardSnapshotPayload;
  compatibilityFlag: boolean;
  previous?: CardRecord;
}

export interface SyncDiffPlan {
  toAdd: PlannedCardChange[];
  toUpdate: PlannedCardChange[];
  toMove: PlannedCardChange[];
  toRestore: PlannedCardChange[];
  toArchive: CardRecord[];
  unchanged: PlannedCardChange[];
  skillsToUpsert: Array<{
    id: string;
    name: string;
    domain: string;
    description: string;
  }>;
  manifestHash: string;
}

export interface PlanSyncDiffInput {
  parsedCards: Array<{
    card: ParsedCard;
    snapshotPayload: CardSnapshotPayload;
  }>;
  existingCards: CardRecord[];
  existingSnapshots: ExistingSnapshotMeta[];
  confirmEmptyArchive?: boolean;
}

export interface PlanSyncDiffResult {
  ok: boolean;
  errors: SyncErrorItem[];
  plan: SyncDiffPlan;
}

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  if (setA.size !== b.length) return false;
  for (const item of b) {
    if (!setA.has(item)) return false;
  }
  return true;
}

export function planSyncDiff(input: PlanSyncDiffInput): PlanSyncDiffResult {
  const errors: SyncErrorItem[] = [];
  const toAdd: PlannedCardChange[] = [];
  const toUpdate: PlannedCardChange[] = [];
  const toMove: PlannedCardChange[] = [];
  const toRestore: PlannedCardChange[] = [];
  const toArchive: CardRecord[] = [];
  const unchanged: PlannedCardChange[] = [];

  // 1. Check duplicate card_id and slug within scanned manifest
  const seenCardIds = new Map<string, string>();
  const seenSlugs = new Map<string, string>();

  for (const entry of input.parsedCards) {
    const { card_id, slug } = entry.card.frontmatter;
    const prevIdPath = seenCardIds.get(card_id);
    if (prevIdPath) {
      errors.push({
        path: entry.card.contentPath,
        cardId: card_id,
        code: "DUPLICATE_ID",
        message: `Duplicate card_id '${card_id}' (already defined in ${prevIdPath})`,
      });
    } else {
      seenCardIds.set(card_id, entry.card.contentPath);
    }

    const prevSlugPath = seenSlugs.get(slug);
    if (prevSlugPath) {
      errors.push({
        path: entry.card.contentPath,
        cardId: card_id,
        code: "VALIDATION_ERROR",
        message: `Duplicate slug '${slug}' (already used in ${prevSlugPath})`,
      });
    } else {
      seenSlugs.set(slug, entry.card.contentPath);
    }
  }

  // 2. Guard against accidental empty-directory wipe
  const activeExistingCount = input.existingCards.filter(
    (c) => c.archivedAt === null,
  ).length;
  if (
    input.parsedCards.length === 0 &&
    activeExistingCount > 0 &&
    !input.confirmEmptyArchive
  ) {
    errors.push({
      path: ".",
      code: "EMPTY_LIBRARY_CONFIRM_REQUIRED",
      message: `Content scan found 0 cards while ${activeExistingCount} active card(s) exist in index. Pass confirmEmptyArchive=true to bulk archive.`,
    });
  }

  const existingById = new Map<string, CardRecord>();
  for (const card of input.existingCards) {
    existingById.set(card.id, card);
  }

  const snapshotsByCardId = new Map<string, ExistingSnapshotMeta[]>();
  for (const snap of input.existingSnapshots) {
    const list = snapshotsByCardId.get(snap.cardId) ?? [];
    list.push(snap);
    snapshotsByCardId.set(snap.cardId, list);
  }

  // 3. Collect skills and classify each scanned card
  const skillsMap = new Map<
    string,
    { id: string; name: string; domain: string; description: string }
  >();

  for (const entry of input.parsedCards) {
    const { card, snapshotPayload } = entry;
    const fm = card.frontmatter;

    for (const skillId of fm.skill_ids) {
      if (!skillsMap.has(skillId)) {
        skillsMap.set(skillId, {
          id: skillId,
          name: formatSkillName(skillId),
          domain: fm.domain,
          description: "",
        });
      }
    }
    for (const criterion of fm.rubric) {
      if (!skillsMap.has(criterion.skill_id)) {
        skillsMap.set(criterion.skill_id, {
          id: criterion.skill_id,
          name: formatSkillName(criterion.skill_id),
          domain: fm.domain,
          description: criterion.description || "",
        });
      }
    }

    const existing = existingById.get(fm.card_id);
    if (!existing) {
      toAdd.push({ card, snapshotPayload, compatibilityFlag: false });
      continue;
    }

    // ADR-0008 §2: detect reused revision numbers with changed digest/material
    const cardSnapshots = snapshotsByCardId.get(fm.card_id) ?? [];
    let hasConflict = false;
    for (const snap of cardSnapshots) {
      if (
        snap.contentRevision === fm.content_revision &&
        snap.rubricRevision === fm.rubric_revision &&
        snap.digest !== card.snapshotDigest
      ) {
        errors.push({
          path: card.contentPath,
          cardId: fm.card_id,
          code: "REVISION_CONFLICT",
          message: `Reused revision (${fm.content_revision}, ${fm.rubric_revision}) for '${fm.card_id}' has different snapshot digest (${card.snapshotDigest.slice(0, 12)} vs ${snap.digest.slice(0, 12)})`,
        });
        hasConflict = true;
        break;
      }
      if (
        snap.contentRevision === fm.content_revision &&
        snap.contentHash !== card.contentHash
      ) {
        errors.push({
          path: card.contentPath,
          cardId: fm.card_id,
          code: "REVISION_CONFLICT",
          message: `Reused content_revision ${fm.content_revision} for '${fm.card_id}' has modified content hash. Bump content_revision.`,
        });
        hasConflict = true;
        break;
      }
      if (
        snap.rubricRevision === fm.rubric_revision &&
        snap.rubricHash !== card.rubricHash
      ) {
        errors.push({
          path: card.contentPath,
          cardId: fm.card_id,
          code: "REVISION_CONFLICT",
          message: `Reused rubric_revision ${fm.rubric_revision} for '${fm.card_id}' has modified rubric hash. Bump rubric_revision.`,
        });
        hasConflict = true;
        break;
      }
    }

    if (hasConflict) {
      continue;
    }

    const taskKeyChanged = existing.taskKey !== fm.task_key;
    const skillsChanged = !sameStringSet(existing.skillIds, fm.skill_ids);
    const compatibilityFlag =
      existing.compatibilityFlag || taskKeyChanged || skillsChanged;

    const pathOrSlugChanged =
      existing.contentPath !== card.contentPath || existing.slug !== fm.slug;
    const snapshotChanged =
      existing.activeSnapshotDigest !== card.snapshotDigest;

    if (existing.archivedAt !== null) {
      toRestore.push({
        card,
        snapshotPayload,
        compatibilityFlag,
        previous: existing,
      });
    } else if (pathOrSlugChanged && !snapshotChanged && !compatibilityFlag) {
      toMove.push({
        card,
        snapshotPayload,
        compatibilityFlag: existing.compatibilityFlag,
        previous: existing,
      });
    } else if (snapshotChanged || pathOrSlugChanged || taskKeyChanged || skillsChanged) {
      toUpdate.push({
        card,
        snapshotPayload,
        compatibilityFlag,
        previous: existing,
      });
    } else {
      unchanged.push({
        card,
        snapshotPayload,
        compatibilityFlag: existing.compatibilityFlag,
        previous: existing,
      });
    }
  }

  // 4. Cards missing from disk are soft-archived (never cascade-deleted)
  for (const existing of input.existingCards) {
    if (!seenCardIds.has(existing.id) && existing.archivedAt === null) {
      toArchive.push(existing);
    }
  }

  const manifestHash = computeManifestHash(
    input.parsedCards.map((entry) => ({
      contentPath: entry.card.contentPath,
      cardId: entry.card.frontmatter.card_id,
      snapshotDigest: entry.card.snapshotDigest,
    })),
  );

  return {
    ok: errors.length === 0,
    errors,
    plan: {
      toAdd,
      toUpdate,
      toMove,
      toRestore,
      toArchive,
      unchanged,
      skillsToUpsert: [...skillsMap.values()],
      manifestHash,
    },
  };
}
