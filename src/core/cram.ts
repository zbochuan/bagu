// @see doc/subsystems/session-and-scheduling.md
import type {
  AssessmentRecord,
  CardRecord,
  CardType,
  FsrsRating,
  FsrsReviewLogRecord,
  ObservationRecord,
  PersonalTakeawayRecord,
  ReviewItem,
} from "./contracts";

export interface CramHardCard {
  cardId: string;
  cardTitle: string;
  cardType: CardType;
  cardDomain?: string;
  skillIds: string[];
  againCount: number;
  hardCount: number;
  lastRating: FsrsRating;
  lastReviewedAt: string;
  takeaways: PersonalTakeawayRecord[];
}

export interface CramWeakCriterion {
  key: string;
  cardId: string;
  cardTitle: string;
  cardType: CardType;
  criterionId: string;
  criterionTitle: string;
  skillId: string;
  failCount: number;
  partialCount: number;
  invalidatedCount: number;
  evidenceInvalidated: boolean;
  latestVerdict: "partial" | "fail";
  latestRationale: string;
  latestAt: string;
  takeaways: PersonalTakeawayRecord[];
}

export interface CramSyntaxLookup {
  key: string;
  label: string;
  cheatsheetId: string | null;
  count: number;
  lastLookedUpAt: string;
  cardTitles: string[];
}

export interface CramTakeawayItem {
  id: string;
  cardId: string;
  cardTitle: string;
  cardType: CardType;
  cardDomain?: string;
  skillId: string | null;
  sessionId: string | null;
  note: string;
  updatedAt: string;
}

export interface CramSheetData {
  generatedAt: string;
  hardCards: CramHardCard[];
  weakCriteria: CramWeakCriterion[];
  syntaxLookups: CramSyntaxLookup[];
  takeaways: CramTakeawayItem[];
}

export interface BuildCramSheetInput {
  generatedAt: string;
  cards: CardRecord[];
  reviewItems: ReviewItem[];
  reviewLogs: FsrsReviewLogRecord[];
  assessments: AssessmentRecord[];
  observations: ObservationRecord[];
  takeaways: PersonalTakeawayRecord[];
  criterionTitles?: Map<string, string>;
  sessionCriterionTitles?: Map<string, string>;
}

function parseLookupLabel(obs: ObservationRecord): {
  key: string;
  label: string;
  cheatsheetId: string | null;
} {
  try {
    const parsed = JSON.parse(obs.payloadJson) as {
      cheatsheetId?: unknown;
      title?: unknown;
      query?: unknown;
      api?: unknown;
    };
    const cheatsheetId =
      typeof parsed.cheatsheetId === "string" && parsed.cheatsheetId.trim()
        ? parsed.cheatsheetId.trim()
        : null;
    const rawTitle =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : typeof parsed.api === "string" && parsed.api.trim()
          ? parsed.api.trim()
          : typeof parsed.query === "string" && parsed.query.trim()
            ? parsed.query.trim()
            : cheatsheetId ?? "cheatsheet";
    return {
      key: cheatsheetId ?? rawTitle.toLowerCase(),
      label: rawTitle,
      cheatsheetId,
    };
  } catch {
    return { key: "cheatsheet", label: "cheatsheet", cheatsheetId: null };
  }
}

export function buildCramSheet(input: BuildCramSheetInput): CramSheetData {
  const cardById = new Map(input.cards.map((c) => [c.id, c]));
  const reviewItemById = new Map(input.reviewItems.map((r) => [r.id, r]));

  const takeawaysByCard = new Map<string, PersonalTakeawayRecord[]>();
  const sortedTakeaways = [...input.takeaways].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  for (const t of sortedTakeaways) {
    const cardList = takeawaysByCard.get(t.cardId) ?? [];
    cardList.push(t);
    takeawaysByCard.set(t.cardId, cardList);
  }

  // 1. Cards previously rated Again / Hard
  const hardMap = new Map<string, CramHardCard>();
  const sortedLogs = [...input.reviewLogs].sort((a, b) =>
    b.reviewedAt.localeCompare(a.reviewedAt),
  );
  for (const log of sortedLogs) {
    if (log.rating !== "again" && log.rating !== "hard") continue;
    const item = reviewItemById.get(log.reviewItemId);
    if (!item) continue;
    const card = cardById.get(item.cardId);
    const existing = hardMap.get(item.cardId);
    if (!existing) {
      hardMap.set(item.cardId, {
        cardId: item.cardId,
        cardTitle: card?.title ?? item.cardId,
        cardType: card?.type ?? "ai_coding",
        cardDomain: card?.domain,
        skillIds: card?.skillIds ?? (item.skillId ? [item.skillId] : []),
        againCount: log.rating === "again" ? 1 : 0,
        hardCount: log.rating === "hard" ? 1 : 0,
        lastRating: log.rating,
        lastReviewedAt: log.reviewedAt,
        takeaways: takeawaysByCard.get(item.cardId) ?? [],
      });
    } else {
      if (log.rating === "again") existing.againCount += 1;
      if (log.rating === "hard") existing.hardCount += 1;
    }
  }
  const hardCards = [...hardMap.values()].sort((a, b) => {
    const scoreA = a.againCount * 2 + a.hardCount;
    const scoreB = b.againCount * 2 + b.hardCount;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.lastReviewedAt.localeCompare(a.lastReviewedAt);
  });

  // 2. Partial / Fail criteria from bagu & coding debriefs
  const criteriaGroups = new Map<
    string,
    {
      cardId: string;
      criterionId: string;
      skillId: string;
      verified: AssessmentRecord[];
      invalidated: AssessmentRecord[];
    }
  >();
  const sortedAssessments = [...input.assessments].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  for (const a of sortedAssessments) {
    if (a.verdict !== "partial" && a.verdict !== "fail") continue;
    const key = `${a.cardId}::${a.criterionId}::${a.skillId}`;
    const group = criteriaGroups.get(key) ?? {
      cardId: a.cardId,
      criterionId: a.criterionId,
      skillId: a.skillId,
      verified: [],
      invalidated: [],
    };
    if (a.evidenceInvalidated) {
      group.invalidated.push(a);
    } else {
      group.verified.push(a);
    }
    criteriaGroups.set(key, group);
  }

  const resolveTitle = (a: AssessmentRecord): string =>
    input.sessionCriterionTitles?.get(`${a.sessionId}::${a.criterionId}`) ??
    input.criterionTitles?.get(`${a.cardId}::${a.criterionId}`) ??
    a.criterionId;

  const weakCriteria: CramWeakCriterion[] = [...criteriaGroups.entries()]
    .map(([key, group]) => {
      const card = cardById.get(group.cardId);
      const displayAssessment = group.verified[0] ?? group.invalidated[0]!;
      const evidenceInvalidated = group.verified.length === 0;
      const failCount = group.verified.filter((a) => a.verdict === "fail").length;
      const partialCount = group.verified.filter((a) => a.verdict === "partial").length;
      // Match whole-card takeaways (skillId === null) and notes scoped to this criterion's skillId.
      const matchedTakeaways = (takeawaysByCard.get(group.cardId) ?? []).filter(
        (t) => t.skillId === null || t.skillId === group.skillId,
      );
      return {
        key,
        cardId: group.cardId,
        cardTitle: card?.title ?? group.cardId,
        cardType: card?.type ?? "ai_coding",
        criterionId: group.criterionId,
        criterionTitle: resolveTitle(displayAssessment),
        skillId: group.skillId,
        failCount,
        partialCount,
        invalidatedCount: group.invalidated.length,
        evidenceInvalidated,
        latestVerdict: displayAssessment.verdict as "partial" | "fail",
        latestRationale: evidenceInvalidated
          ? "Raw evidence was deleted; verdict preserved as unverifiable."
          : displayAssessment.rationale,
        latestAt: displayAssessment.createdAt,
        takeaways: matchedTakeaways,
      };
    })
    .sort((a, b) => {
      const scoreA = a.failCount * 2 + a.partialCount;
      const scoreB = b.failCount * 2 + b.partialCount;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.invalidatedCount !== a.invalidatedCount) {
        return b.invalidatedCount - a.invalidatedCount;
      }
      return b.latestAt.localeCompare(a.latestAt);
    });

  // 3. Frequently triggered syntax_lookup observations
  const lookupMap = new Map<
    string,
    { label: string; cheatsheetId: string | null; count: number; lastLookedUpAt: string; cards: Set<string> }
  >();
  for (const obs of input.observations) {
    if (obs.deletedAt !== null || obs.eventType !== "syntax_lookup") continue;
    const { key, label, cheatsheetId } = parseLookupLabel(obs);
    const cardTitle = cardById.get(obs.cardId)?.title ?? obs.cardId;
    const existing = lookupMap.get(key);
    if (!existing) {
      lookupMap.set(key, {
        label,
        cheatsheetId,
        count: 1,
        lastLookedUpAt: obs.createdAt,
        cards: new Set([cardTitle]),
      });
    } else {
      existing.count += 1;
      if (obs.createdAt > existing.lastLookedUpAt) {
        existing.lastLookedUpAt = obs.createdAt;
      }
      existing.cards.add(cardTitle);
    }
  }
  const syntaxLookups: CramSyntaxLookup[] = [...lookupMap.entries()]
    .map(([key, v]) => ({
      key,
      label: v.label,
      cheatsheetId: v.cheatsheetId,
      count: v.count,
      lastLookedUpAt: v.lastLookedUpAt,
      cardTitles: [...v.cards].sort(),
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.lastLookedUpAt.localeCompare(a.lastLookedUpAt);
    });

  // 4. Personal takeaways enriched with card metadata
  const takeaways: CramTakeawayItem[] = sortedTakeaways.map((t) => {
    const card = cardById.get(t.cardId);
    return {
      id: t.id,
      cardId: t.cardId,
      cardTitle: card?.title ?? t.cardId,
      cardType: card?.type ?? "ai_coding",
      cardDomain: card?.domain,
      skillId: t.skillId,
      sessionId: t.sessionId,
      note: t.note,
      updatedAt: t.updatedAt,
    };
  });

  return {
    generatedAt: input.generatedAt,
    hardCards,
    weakCriteria,
    syntaxLookups,
    takeaways,
  };
}

export function formatCramMarkdown(sheet: CramSheetData): string {
  const dateLabel = sheet.generatedAt.slice(0, 10);
  const lines: string[] = [
    `# Bagu Cram Sheet (${dateLabel})`,
    "",
    `> Generated for rapid pre-interview retrieval priming. ` +
      `${sheet.takeaways.length} takeaways · ${sheet.weakCriteria.length} weak criteria · ` +
      `${sheet.hardCards.length} hard/again cards · ${sheet.syntaxLookups.length} syntax lookups.`,
    "",
  ];

  lines.push("## 1. Personal Takeaways");
  if (sheet.takeaways.length === 0) {
    lines.push("- _No personal takeaways recorded yet._");
  } else {
    for (const t of sheet.takeaways) {
      const skill = t.skillId ? ` [\`${t.skillId}\`]` : "";
      lines.push(`- **${t.cardTitle}**${skill}: ${t.note}`);
    }
  }
  lines.push("");

  lines.push("## 2. Weak Criteria (Partial / Fail)");
  if (sheet.weakCriteria.length === 0) {
    lines.push("- _No partial or failed criteria recorded yet._");
  } else {
    for (const c of sheet.weakCriteria) {
      const counts = [
        c.failCount > 0 ? `${c.failCount} fail` : null,
        c.partialCount > 0 ? `${c.partialCount} partial` : null,
        c.invalidatedCount > 0 ? `${c.invalidatedCount} unverifiable` : null,
      ]
        .filter(Boolean)
        .join(", ");
      const unvTag = c.evidenceInvalidated ? " [UNVERIFIABLE]" : "";
      const rationale = c.latestRationale ? ` — ${c.latestRationale}` : "";
      lines.push(
        `- [ ] **${c.cardTitle}** · ${c.criterionTitle} ([\`${c.skillId}\`], ${counts})${unvTag}${rationale}`,
      );
    }
  }
  lines.push("");

  lines.push("## 3. Cards Rated Again / Hard");
  if (sheet.hardCards.length === 0) {
    lines.push("- _No Again or Hard review logs yet._");
  } else {
    for (const h of sheet.hardCards) {
      const stats = [
        h.againCount > 0 ? `Again x${h.againCount}` : null,
        h.hardCount > 0 ? `Hard x${h.hardCount}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      const skills = h.skillIds.length ? ` · skills: ${h.skillIds.map((s) => `\`${s}\``).join(", ")}` : "";
      lines.push(`- [ ] **${h.cardTitle}** (${h.cardType}, ${stats})${skills}`);
      for (const note of h.takeaways) {
        lines.push(`  - Note: ${note.note}`);
      }
    }
  }
  lines.push("");

  lines.push("## 4. Frequently Looked-Up Syntax");
  if (sheet.syntaxLookups.length === 0) {
    lines.push("- _No syntax lookups recorded yet._");
  } else {
    for (const s of sheet.syntaxLookups) {
      const cards = s.cardTitles.length ? ` (${s.cardTitles.join(", ")})` : "";
      lines.push(`- **${s.label}** — ${s.count}x${cards}`);
    }
  }
  lines.push("");

  return lines.join("\n");
}
