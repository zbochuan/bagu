"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CardType, SessionRecord } from "@/core/contracts";
import { apiPost } from "./api-client";
import { cardTypeRoute, type StartSessionPayload } from "./ui-types";

export function useStartRelatedSession(
  session: SessionRecord | undefined,
  cardType: CardType | undefined,
) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  async function startPracticeSession(opts?: { linkParent?: boolean }) {
    if (!session || !cardType || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const payload: StartSessionPayload = {
        cardId: session.cardId,
        mode: "practice",
        strictness: session.strictness,
        assistLevel: session.assistLevel,
        reviewItemId: session.reviewItemId,
        ...(opts?.linkParent ? { parentSessionId: session.id } : {}),
      };
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", payload);
      router.push(cardTypeRoute(cardType, res.session.id));
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "Failed to start new session");
      setStarting(false);
    }
  }

  return {
    starting,
    startError,
    startBlindPractice: () => startPracticeSession({ linkParent: true }),
    startRedoSession: () => startPracticeSession({ linkParent: true }),
  };
}
