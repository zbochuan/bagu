// @see doc/subsystems/content-and-cards.md
import { and, eq, inArray, ne } from "drizzle-orm";
import type { CardRecord, SessionStage, WeaknessStatus } from "../../core/contracts";
import {
  computeCardMasteryMap,
  type CardMasteryInfo,
} from "../../core/content/mastery";
import type { BaguDb } from "../db/client";
import { fsrsStates, reviewItems, sessions, weaknessItems } from "../db/schema";

export async function loadCardMasteryMap(
  db: BaguDb,
  cards: CardRecord[],
  passedIds: string[],
  nowIso: string = new Date().toISOString(),
): Promise<Record<string, CardMasteryInfo>> {
  if (cards.length === 0) return {};

  const [activeSessionRows, completedSessionRows, reviewRows, weaknessRows] = await Promise.all([
    db
      .select({
        id: sessions.id,
        cardId: sessions.cardId,
        stage: sessions.stage,
        updatedAt: sessions.updatedAt,
      })
      .from(sessions)
      .where(ne(sessions.stage, "COMPLETED")),
    db
      .selectDistinct({ cardId: sessions.cardId })
      .from(sessions)
      .where(and(eq(sessions.stage, "COMPLETED"), eq(sessions.mode, "learning"))),
    db
      .select({
        id: reviewItems.id,
        cardId: reviewItems.cardId,
        targetType: reviewItems.targetType,
        status: reviewItems.status,
        due: fsrsStates.due,
        reps: fsrsStates.reps,
        scheduledDays: fsrsStates.scheduledDays,
      })
      .from(reviewItems)
      .leftJoin(fsrsStates, eq(reviewItems.id, fsrsStates.reviewItemId))
      .where(eq(reviewItems.status, "active")),
    db
      .select({
        skillId: weaknessItems.skillId,
        taskKey: weaknessItems.taskKey,
        title: weaknessItems.title,
        status: weaknessItems.status,
      })
      .from(weaknessItems)
      .where(
        and(
          inArray(weaknessItems.status, ["confirmed", "improving"]),
        ),
      ),
  ]);

  return computeCardMasteryMap({
    cards,
    passedIds,
    studiedIds: completedSessionRows.map((s) => s.cardId),
    activeSessions: activeSessionRows.map((s) => ({
      ...s,
      stage: s.stage as SessionStage,
    })),
    reviewItems: reviewRows.map((r) => ({
      id: r.id,
      cardId: r.cardId,
      targetType: r.targetType as "card" | "skill_task",
      status: r.status as "active" | "suspended" | "retired",
      fsrsState:
        r.due !== null && r.reps !== null && r.scheduledDays !== null
          ? { due: r.due, reps: r.reps, scheduledDays: r.scheduledDays }
          : null,
    })),
    weaknesses: weaknessRows.map((w) => ({
      ...w,
      status: w.status as WeaknessStatus,
    })),
    nowIso,
  });
}
