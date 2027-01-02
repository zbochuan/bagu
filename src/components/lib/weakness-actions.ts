"use client";

import type {
  CardType,
  ReviewItem,
  WeaknessItemRecord,
} from "@/core/contracts";
import { apiPost } from "./api-client";
import { cardTypeRoute } from "./ui-types";
import { rememberOrigin } from "./practice-origin";

export interface EnrollWeaknessResponse {
  weakness: WeaknessItemRecord;
  createdReviewItem: ReviewItem | null;
}

export interface EnrollProposalInput {
  skillId: string;
  title: string;
  prompt?: string;
  successCondition?: string;
  targetCardId?: string;
  sessionId?: string;
  taskKey?: string | null;
}

/**
 * Idempotently creates or links a targeted `skill_task` ReviewItem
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
 * Enrolls an examiner-proposed skill directly into the targeted review queue
 * (creating the weakness row if none exists yet).
 */
export async function enrollSkillProposalInQueue(
  input: EnrollProposalInput,
): Promise<EnrollWeaknessResponse> {
  return apiPost<EnrollWeaknessResponse>("/api/weaknesses/enroll", input);
}

async function startTargetedSession(
  reviewItem: ReviewItem | null,
  origin = "/review",
  isCurrent: () => boolean = () => true,
): Promise<string> {
  // Keep completed writes, but stop the launch if its originating view has gone away.
  if (!isCurrent()) throw new DOMException("Practice launch cancelled", "AbortError");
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
  if (!isCurrent()) throw new DOMException("Practice launch cancelled", "AbortError");
  rememberOrigin(started.session.id, origin);
  return cardTypeRoute(started.card.type, started.session.id);
}

/**
 * Ensures a targeted `skill_task` ReviewItem exists for the weakness, launches
 * a short independent Practice verification session bound to that ReviewItem,
 * and returns the arena route to navigate to.
 */
export async function launchTargetedWeaknessCheck(
  weaknessId: string,
  origin?: string,
  isCurrent?: () => boolean,
): Promise<string> {
  const enrolled = await enrollWeaknessInQueue(weaknessId);
  return startTargetedSession(enrolled.createdReviewItem, origin, isCurrent);
}

/**
 * Enrolls an examiner-proposed skill and immediately launches a short
 * independent Practice verification session bound to its ReviewItem.
 */
export async function launchTargetedProposalCheck(
  input: EnrollProposalInput,
  origin?: string,
  isCurrent?: () => boolean,
): Promise<string> {
  const enrolled = await enrollSkillProposalInQueue(input);
  return startTargetedSession(enrolled.createdReviewItem, origin, isCurrent);
}
