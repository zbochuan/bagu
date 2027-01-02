// @see doc/subsystems/content-and-cards.md
import type {
  CardRecord,
  CardType,
  Difficulty,
  FsrsStateRecord,
  ReviewItem,
  SessionRecord,
  WeaknessItemRecord,
} from "../contracts";
import { formatHot100Topic, hot100 } from "../hot100";
import { formatSkillLabel } from "./skill-label";

export type CardMasteryStatus =
  | "weakness"
  | "draft"
  | "due"
  | "mastered"
  | "studied"
  | "unpracticed";

export interface CardMasteryInfo {
  status: CardMasteryStatus;
  scheduledDays?: number;
  activeSessionId?: string;
  dueAt?: string;
  weaknessTitle?: string;
  passed: boolean;
}

export interface ComputeCardMasteryInput {
  cards: CardRecord[];
  passedIds: string[];
  studiedIds?: string[];
  activeSessions: Pick<SessionRecord, "id" | "cardId" | "stage" | "updatedAt">[];
  reviewItems: Array<Pick<ReviewItem, "id" | "cardId" | "targetType" | "status"> & { fsrsState?: Pick<FsrsStateRecord, "due" | "reps" | "scheduledDays"> | null }>;
  weaknesses: Pick<WeaknessItemRecord, "skillId" | "taskKey" | "title" | "status">[];
  nowIso: string;
}

export function endOfLocalDayIso(nowIso: string): string {
  const d = new Date(nowIso);
  if (Number.isNaN(d.getTime())) return nowIso;
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

export function computeCardMasteryMap(
  input: ComputeCardMasteryInput,
): Record<string, CardMasteryInfo> {
  const passedSet = new Set(input.passedIds);
  const studiedSet = new Set(input.studiedIds ?? []);
  const cutoffIso = endOfLocalDayIso(input.nowIso);

  const activeSessionByCard = new Map<string, string>();
  const sortedActive = [...input.activeSessions]
    .filter((s) => s.stage !== "COMPLETED")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const s of sortedActive) {
    if (!activeSessionByCard.has(s.cardId)) {
      activeSessionByCard.set(s.cardId, s.id);
    }
  }

  const dueByCard = new Map<string, string>();
  const scheduledDaysByCard = new Map<string, number>();
  for (const item of input.reviewItems) {
    if (item.status !== "active" || !item.fsrsState) continue;
    const { due, reps, scheduledDays } = item.fsrsState;
    const eligible = reps > 0 || item.targetType === "skill_task";
    if (!eligible) continue;

    if (scheduledDays > 0) {
      const prev = scheduledDaysByCard.get(item.cardId) ?? 0;
      if (scheduledDays > prev) scheduledDaysByCard.set(item.cardId, scheduledDays);
    }
    if (due <= cutoffIso) {
      const prevDue = dueByCard.get(item.cardId);
      if (!prevDue || due < prevDue) dueByCard.set(item.cardId, due);
    }
  }

  const activeWeaknesses = input.weaknesses.filter(
    (w) => w.status === "confirmed" || w.status === "improving",
  );
  const weaknessByTaskKey = new Map<string, string>();
  const weaknessBySkillId = new Map<string, string>();
  for (const w of activeWeaknesses) {
    if (w.taskKey && !weaknessByTaskKey.has(w.taskKey)) {
      weaknessByTaskKey.set(w.taskKey, w.title);
    }
    if (!w.taskKey && !weaknessBySkillId.has(w.skillId)) {
      weaknessBySkillId.set(w.skillId, w.title);
    }
  }

  const result: Record<string, CardMasteryInfo> = {};
  for (const card of input.cards) {
    const passed = passedSet.has(card.id);
    const scheduledDays = scheduledDaysByCard.get(card.id);
    const weaknessTitle =
      weaknessByTaskKey.get(card.taskKey) ??
      card.skillIds.map((id) => weaknessBySkillId.get(id)).find(Boolean);
    const activeSessionId = activeSessionByCard.get(card.id);
    const dueAt = dueByCard.get(card.id);

    if (weaknessTitle) {
      result[card.id] = {
        status: "weakness",
        weaknessTitle,
        scheduledDays,
        activeSessionId,
        dueAt,
        passed,
      };
    } else if (activeSessionId) {
      result[card.id] = {
        status: "draft",
        activeSessionId,
        scheduledDays,
        dueAt,
        passed,
      };
    } else if (dueAt) {
      result[card.id] = {
        status: "due",
        dueAt,
        scheduledDays,
        passed,
      };
    } else if (passed) {
      result[card.id] = {
        status: "mastered",
        scheduledDays: scheduledDays && scheduledDays > 0 ? Math.round(scheduledDays) : undefined,
        passed: true,
      };
    } else if (studiedSet.has(card.id)) {
      result[card.id] = { status: "studied", passed: false };
    } else {
      result[card.id] = { status: "unpracticed", passed: false };
    }
  }

  return result;
}

export interface TopicGroupDescriptor {
  key: string;
  label: string;
  order: number;
}

export interface TopicGroupSummary {
  key: string;
  label: string;
  order: number;
  cardCount: number;
  masteredCount: number;
  studiedCount: number;
  historicalPassedCount: number;
  dueCount: number;
  weaknessCount: number;
  draftCount: number;
  totalMinutes: number;
}

const BAGU_DOMAIN_LABELS: Record<string, { label: string; order: number }> = {
  transformers: { label: "Transformer & Attention", order: 1 },
  inference: { label: "Inference & Serving", order: 2 },
  systems: { label: "CUDA, Memory & Distributed", order: 3 },
  training: { label: "Training & Fine-Tuning", order: 4 },
  rag: { label: "RAG & Retrieval", order: 5 },
  general: { label: "General Theory", order: 6 },
};

function titleCaseDomain(domain: string): string {
  return domain
    .split(/[_-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

export function resolveCardTopicGroup(card: CardRecord): TopicGroupDescriptor {
  const hot = hot100.get(card.id);
  if (hot) {
    return {
      key: `hot100:${hot.topic}`,
      label: hot.topic,
      order: 100 + hot.order,
    };
  }

  if (card.type === "ai_coding") {
    const tagSet = new Set(card.tags.map((t) => t.toLowerCase()));
    if (tagSet.has("kv-cache") || tagSet.has("inference") || card.domain === "inference") {
      return { key: "ai:inference", label: "Inference & KV Cache", order: 2 };
    }
    if (tagSet.has("cuda") || tagSet.has("distributed") || card.domain === "systems") {
      return { key: "ai:systems", label: "Memory & Distributed", order: 3 };
    }
    if (card.domain === "transformers" || tagSet.has("transformer") || tagSet.has("attention")) {
      return { key: "ai:transformers", label: "Transformer Core Ops", order: 1 };
    }
    return {
      key: `ai:${card.domain}`,
      label: titleCaseDomain(card.domain),
      order: 10,
    };
  }

  if (card.type === "bagu") {
    const meta = BAGU_DOMAIN_LABELS[card.domain.toLowerCase()];
    if (meta) {
      return { key: `bagu:${card.domain.toLowerCase()}`, label: meta.label, order: meta.order };
    }
    return {
      key: `bagu:${card.domain.toLowerCase()}`,
      label: titleCaseDomain(card.domain),
      order: 20,
    };
  }

  if (card.type === "syntax_drill") {
    if (card.domain === "python_basics") {
      const lessonMatch = /lesson-(\d+)/i.exec(card.tags.join(" "));
      const lessonNum = lessonMatch ? Number(lessonMatch[1]) : 0;
      if (lessonNum >= 1 && lessonNum <= 3) {
        return { key: "pycourse:part1", label: "Part 1 · Core Types & Loops", order: 1 };
      }
      if (lessonNum >= 4 && lessonNum <= 6) {
        return { key: "pycourse:part2", label: "Part 2 · Dicts, Sets & Functions", order: 2 };
      }
      if (lessonNum >= 7 && lessonNum <= 9) {
        return { key: "pycourse:part3", label: "Part 3 · Comprehensions, Sorting & Collections", order: 3 };
      }
      if (lessonNum >= 10 && lessonNum <= 12) {
        return { key: "pycourse:part4", label: "Part 4 · Stacks, Queues, Heaps & Classes", order: 4 };
      }
      return { key: "pycourse:other", label: "Python 2h Course", order: 5 };
    }
    if (card.domain === "ai_coding") {
      return { key: "drill:numpy", label: "NumPy & Tensor Ops", order: 1 };
    }
    if (card.domain === "algorithms") {
      return { key: "drill:algorithms", label: "Python Algorithms", order: 2 };
    }
    return {
      key: `drill:${card.domain}`,
      label: titleCaseDomain(card.domain),
      order: 10,
    };
  }

  return {
    key: `other:${card.domain}`,
    label: titleCaseDomain(card.domain),
    order: 999,
  };
}

function matchesMastery(info: CardMasteryInfo | undefined, filter: CardMasteryStatus): boolean {
  // A weakness has priority in the mastery map, but the draft is still resumable.
  if (filter === "draft" && info?.status === "weakness") return Boolean(info.activeSessionId);
  return (info?.status ?? "unpracticed") === filter;
}

export function buildTopicGroups(
  cards: CardRecord[],
  masteryMap: Record<string, CardMasteryInfo>,
): TopicGroupSummary[] {
  const map = new Map<string, TopicGroupSummary>();

  for (const card of cards) {
    const desc = resolveCardTopicGroup(card);
    let group = map.get(desc.key);
    if (!group) {
      group = {
        key: desc.key,
        label: desc.label,
        order: desc.order,
        cardCount: 0,
        masteredCount: 0,
        studiedCount: 0,
        historicalPassedCount: 0,
        dueCount: 0,
        weaknessCount: 0,
        draftCount: 0,
        totalMinutes: 0,
      };
      map.set(desc.key, group);
    } else if (desc.order < group.order) {
      group.order = desc.order;
    }

    group.cardCount += 1;
    group.totalMinutes += card.timeBudgetMin;
    const info = masteryMap[card.id];
    if (info?.status === "mastered") group.masteredCount += 1;
    if (info?.status === "studied") group.studiedCount += 1;
    if (info?.passed) group.historicalPassedCount += 1;
    if (info?.status === "due") group.dueCount += 1;
    if (info?.status === "weakness") group.weaknessCount += 1;
    if (matchesMastery(info, "draft")) group.draftCount += 1;
  }

  return [...map.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

export type TrackFilter = "all" | "ai_coding" | "hot100";

export interface CardFilterCriteria {
  track?: TrackFilter;
  topicKey?: string;
  domain?: string;
  difficulty?: Difficulty | "";
  mastery?: CardMasteryStatus | "";
  cardType?: CardType | "";
  maxMinutes?: number | null;
  search?: string;
}

export function filterCards(
  cards: CardRecord[],
  masteryMap: Record<string, CardMasteryInfo>,
  criteria: CardFilterCriteria,
): CardRecord[] {
  const q = (criteria.search ?? "").trim().toLowerCase();
  const isNumberQuery = /^#?\d+$/.test(q);
  const queryNum = isNumberQuery ? Number(q.replace("#", "")) : null;

  return cards.filter((card) => {
    const problem = hot100.get(card.id);
    if (criteria.track === "hot100" && !problem) return false;
    if (criteria.track === "ai_coding" && card.type !== "ai_coding") return false;
    if (criteria.cardType && card.type !== criteria.cardType) return false;
    if (criteria.domain && card.domain !== criteria.domain) return false;
    if (criteria.difficulty && card.difficulty !== criteria.difficulty) return false;
    if (criteria.maxMinutes && card.timeBudgetMin > criteria.maxMinutes) return false;

    if (criteria.topicKey) {
      const group = resolveCardTopicGroup(card);
      if (group.key !== criteria.topicKey) return false;
    }

    if (criteria.mastery && !matchesMastery(masteryMap[card.id], criteria.mastery)) return false;

    if (!q) return true;
    if (isNumberQuery && (problem || q.startsWith("#"))) return problem?.number === queryNum;

    return (
      card.title.toLowerCase().includes(q) ||
      card.id.toLowerCase().includes(q) ||
      card.domain.toLowerCase().includes(q) ||
      (problem?.title.toLowerCase().includes(q) ?? false) ||
      (problem?.topic.toLowerCase().includes(q) ?? false) ||
      (problem ? formatHot100Topic(problem.topic, "en").toLowerCase().includes(q) : false) ||
      card.tags.some((t) => t.toLowerCase().includes(q)) ||
      card.skillIds.some((id) =>
        id.toLowerCase().includes(q) || formatSkillLabel(id).toLowerCase().includes(q)
      )
    );
  });
}
