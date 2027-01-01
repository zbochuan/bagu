"use client";

import { useContext, useState } from "react";
import { useRouter } from "next/navigation";
import type { CardType, SessionRecord } from "@/core/contracts";
import { PracticeNavigation } from "./practice-navigation";
import { rememberOrigin, useOrigin } from "./practice-origin";
import { apiPost } from "./api-client";
import { cardTypeRoute, type StartSessionPayload } from "./ui-types";

export function useStartRelatedSession(
  session: SessionRecord | undefined,
  cardType: CardType | undefined,
) {
  const router = useRouter();
  const guard = useContext(PracticeNavigation);
  const { origin } = useOrigin(session?.id);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  async function startPracticeSession(opts?: { linkParent?: boolean }) {
    if (!session || !cardType || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      if (guard?.current && !(await guard.current())) {
        setStarting(false);
        return;
      }
      const payload: StartSessionPayload = {
        cardId: session.cardId,
        mode: "practice",
        strictness: session.strictness,
        assistLevel: session.mode === "learning" && session.assistLevel === "L1" && session.cardId.startsWith("pycourse.")
          ? "L2"
          : session.assistLevel,
        reviewItemId: session.reviewItemId,
        ...(opts?.linkParent ? { parentSessionId: session.id } : {}),
      };
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", payload);
      if (origin) rememberOrigin(res.session.id, origin);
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
