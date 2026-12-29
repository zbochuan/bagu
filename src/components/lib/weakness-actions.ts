"use client";

import type {
  CardType,
  ReviewItem,
  WeaknessItemRecord,
} from "@/core/contracts";
import { apiPost } from "./api-client";
import { cardTypeRoute } from "./ui-types";

export interface EnrollWeaknessResponse {
  weakness: WeaknessItemRecord;
  createdReviewItem: ReviewItem | null;
}

/**
 * Idempotently creates or links a targeted 3-minute `skill_task` ReviewItem
 * for the given weakness and adds it to the active review queue.
 */
export async function enrollWeaknessInQueue(
  weaknessId: string,
): Promise<EnrollWeaknessResponse> {
  return apiPost<EnrollWeaknessResponse>(
    `/api/weaknesses/${encodeURIComponent(weaknessId)}`,
    { action: "create_review_item" },
  );
}

/**
 * Ensures a targeted `skill_task` ReviewItem exists for the weakness, launches
 * a short independent Practice verification session bound to that ReviewItem,
 * and returns the arena route to navigate to.
 */
export async function launchTargetedWeaknessCheck(
  weaknessId: string,
): Promise<string> {
  const enrolled = await enrollWeaknessInQueue(weaknessId);
  const reviewItem = enrolled.createdReviewItem;
  if (!reviewItem) {
    throw new Error("Could not create a targeted review item for this weakness.");
  }

  const started = await apiPost<{
    session: { id: string };
    card: { type: CardType };
  }>("/api/sessions", {
    cardId: reviewItem.cardId,
    reviewItemId: reviewItem.id,
    mode: "practice",
    assistLevel: "L2",
  });

  return cardTypeRoute(started.card.type, started.session.id);
}
