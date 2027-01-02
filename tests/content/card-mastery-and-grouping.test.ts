import { describe, expect, it } from "vitest";
import type { CardRecord } from "@/core/contracts";
import {
  buildTopicGroups,
  computeCardMasteryMap,
  filterCards,
} from "@/core/content/mastery";

function makeCard(overrides: Partial<CardRecord> & { id: string }): CardRecord {
  return {
    slug: overrides.id.replace(/[^a-z0-9]+/gi, "-").toLowerCase(),
    type: "ai_coding",
    title: overrides.id,
    domain: "transformers",
    difficulty: "medium",
    tags: ["transformer"],
    source: "seed",
    taskKey: overrides.id,
    contentPath: `ai-coding/${overrides.id}.md`,
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "h1",
    rubricHash: "r1",
    fixturesHash: "f1",
    activeSnapshotDigest: "s1",
    timeBudgetMin: 15,
    skillIds: [`skill.${overrides.id}`],
    cheatsheetRefs: [],
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("computeCardMasteryMap", () => {
  const nowIso = "2026-05-10T10:00:00.000Z";

  it("prioritizes weakness > draft > due > mastered > studied > unpracticed", () => {
    const cards = [
      makeCard({ id: "c_weak", skillIds: ["attention.masking"] }),
      makeCard({ id: "c_weak_only", skillIds: ["attention.masking"] }),
      makeCard({ id: "c_draft" }),
      makeCard({ id: "c_due" }),
      makeCard({ id: "c_mastered" }),
      makeCard({ id: "c_passed_only" }),
      makeCard({ id: "c_studied" }),
      makeCard({ id: "c_new" }),
    ];

    const map = computeCardMasteryMap({
      cards,
      passedIds: ["c_weak", "c_draft", "c_due", "c_mastered", "c_passed_only"],
      studiedIds: ["c_weak", "c_mastered", "c_studied"],
      activeSessions: [
        { id: "s_weak", cardId: "c_weak", stage: "CODING", updatedAt: nowIso },
        { id: "s_old", cardId: "c_weak", stage: "PAUSED", updatedAt: "2026-05-09T10:00:00.000Z" },
        { id: "s_done", cardId: "c_weak_only", stage: "COMPLETED", updatedAt: nowIso },
        { id: "s_draft", cardId: "c_draft", stage: "FOLLOW_UP", updatedAt: nowIso },
      ],
      reviewItems: [
        {
          id: "ri_due",
          cardId: "c_due",
          targetType: "card",
          status: "active",
          fsrsState: { due: "2026-05-10T11:00:00.000Z", reps: 2, scheduledDays: 4 },
        },
        {
          id: "ri_mastered",
          cardId: "c_mastered",
          targetType: "card",
          status: "active",
          fsrsState: { due: "2026-05-18T10:00:00.000Z", reps: 3, scheduledDays: 7.6 },
        },
        {
          // Unpracticed card with sync default due date should NOT be marked due.
          id: "ri_new",
          cardId: "c_new",
          targetType: "card",
          status: "active",
          fsrsState: { due: "2026-01-01T00:00:00.000Z", reps: 0, scheduledDays: 0 },
        },
      ],
      weaknesses: [
        {
          skillId: "attention.masking",
          taskKey: null,
          title: "Causal mask broadcasting",
          status: "confirmed",
        },
      ],
      nowIso,
    });

    expect(map.c_weak?.status).toBe("weakness");
    expect(map.c_weak?.activeSessionId).toBe("s_weak");
    expect(map.c_weak?.weaknessTitle).toBe("Causal mask broadcasting");
    expect(map.c_draft?.status).toBe("draft");
    expect(map.c_draft?.activeSessionId).toBe("s_draft");
    expect(map.c_due?.status).toBe("due");
    expect(map.c_mastered?.status).toBe("mastered");
    expect(map.c_mastered?.scheduledDays).toBe(8);
    expect(map.c_passed_only?.status).toBe("mastered");
    expect(map.c_studied).toEqual({ status: "studied", passed: false });
    expect(map.c_new?.status).toBe("unpracticed");

    const groups = buildTopicGroups(cards, map);
    expect(groups[0]?.masteredCount).toBe(2);
    expect(groups[0]?.studiedCount).toBe(1);
    expect(groups[0]?.weaknessCount).toBe(2);
    expect(groups[0]?.draftCount).toBe(2);
    expect(filterCards(cards, map, { mastery: "draft" }).map(c => c.id)).toEqual(["c_weak", "c_draft"]);
    expect(filterCards(cards, map, { mastery: "weakness" }).map(c => c.id)).toEqual(["c_weak", "c_weak_only"]);
    expect(filterCards(cards, map, { mastery: "draft", search: "masking" }).map(c => c.id)).toEqual(["c_weak"]);
    expect(filterCards(cards, map, { mastery: "studied" }).map((c) => c.id)).toEqual([
      "c_studied",
    ]);
  });
});

describe("buildTopicGroups and filterCards", () => {
  const cards = [
    makeCard({
      id: "attention.self",
      type: "ai_coding",
      title: "Self-Attention",
      domain: "transformers",
      difficulty: "medium",
      timeBudgetMin: 20,
      tags: ["attention", "transformer"],
    }),
    makeCard({
      id: "kv_cache.attention",
      type: "ai_coding",
      title: "KV Cache Decode",
      domain: "transformers",
      difficulty: "hard",
      timeBudgetMin: 25,
      tags: ["kv-cache", "inference"],
    }),
    makeCard({
      id: "algo.two_sum",
      type: "leetcode",
      title: "Two Sum",
      domain: "algorithms",
      difficulty: "easy",
      timeBudgetMin: 10,
      tags: ["hash-table"],
    }),
  ];

  const masteryMap = computeCardMasteryMap({
    cards,
    passedIds: ["attention.self"],
    activeSessions: [],
    reviewItems: [],
    weaknesses: [
      { skillId: "skill.kv_cache.attention", taskKey: null, title: "Cache indexing", status: "improving" },
    ],
    nowIso: "2026-05-10T10:00:00.000Z",
  });

  it("groups cards by roadmap topic with progress counts", () => {
    const groups = buildTopicGroups(cards, masteryMap);
    expect(groups.map((g) => g.key)).toEqual([
      "ai:transformers",
      "ai:inference",
      "hot100:哈希",
    ]);
    expect(groups[0]?.masteredCount).toBe(1);
    expect(groups[0]?.cardCount).toBe(1);
    expect(groups[1]?.weaknessCount).toBe(1);
    expect(groups[2]?.label).toBe("哈希");
  });

  it("keeps roadmap masteredCount aligned with the Mastered filter when passed cards become weak or due", () => {
    const passedButWeakMap = computeCardMasteryMap({
      cards,
      passedIds: ["attention.self", "kv_cache.attention"],
      activeSessions: [],
      reviewItems: [
        {
          id: "ri_att",
          cardId: "attention.self",
          targetType: "card",
          status: "active",
          fsrsState: { due: "2026-05-10T09:00:00.000Z", reps: 2, scheduledDays: 3 },
        },
      ],
      weaknesses: [
        { skillId: "skill.kv_cache.attention", taskKey: null, title: "Cache indexing", status: "confirmed" },
      ],
      nowIso: "2026-05-10T10:00:00.000Z",
    });

    const groups = buildTopicGroups(cards, passedButWeakMap);
    expect(groups.find((g) => g.key === "ai:transformers")?.masteredCount).toBe(0);
    expect(groups.find((g) => g.key === "ai:transformers")?.historicalPassedCount).toBe(1);
    expect(groups.find((g) => g.key === "ai:transformers")?.dueCount).toBe(1);
    expect(groups.find((g) => g.key === "ai:inference")?.masteredCount).toBe(0);
    expect(groups.find((g) => g.key === "ai:inference")?.historicalPassedCount).toBe(1);
    expect(groups.find((g) => g.key === "ai:inference")?.weaknessCount).toBe(1);
    expect(filterCards(cards, passedButWeakMap, { mastery: "mastered" })).toEqual([]);
  });

  it("filters by track, topic, difficulty, mastery, duration, and search", () => {
    expect(filterCards(cards, masteryMap, { track: "ai_coding" }).map((c) => c.id)).toEqual([
      "attention.self",
      "kv_cache.attention",
    ]);
    expect(filterCards(cards, masteryMap, { track: "hot100" }).map((c) => c.id)).toEqual([
      "algo.two_sum",
    ]);
    expect(filterCards(cards, masteryMap, { mastery: "weakness" }).map((c) => c.id)).toEqual([
      "kv_cache.attention",
    ]);
    expect(filterCards(cards, masteryMap, { maxMinutes: 15 }).map((c) => c.id)).toEqual([
      "algo.two_sum",
    ]);
    expect(filterCards(cards, masteryMap, { search: "#1" }).map((c) => c.id)).toEqual([
      "algo.two_sum",
    ]);
    expect(filterCards(cards, masteryMap, { difficulty: "medium" }).map((c) => c.id)).toEqual([
      "attention.self",
    ]);
  });

  it("matches the displayed skill label and raw IDs without crossing skill boundaries", () => {
    const memory = makeCard({ id: "flash", skillIds: ["attention.flash", "systems.memory_bandwidth"] });
    const mask = makeCard({ id: "mask", skillIds: ["tensor.attention.mask-broadcast"] });
    const separate = makeCard({ id: "other", skillIds: ["systems.memory", "systems.bandwidth"] });
    const pool = [memory, mask, separate];
    for (const search of ["Memory Bandwidth", "  mEmOrY bAnD  ", "memory_bandwidth", "SYSTEMS.memory_bandwidth"]) {
      expect(filterCards(pool, {}, { search })).toEqual([memory]);
    }
    for (const search of ["Mask Broadcast", "mask-broadcast", "tensor.attention.mask-broadcast"]) {
      expect(filterCards(pool, {}, { search })).toEqual([mask]);
    }
    expect(filterCards(pool, {}, { search: "Memory Bandwidth", difficulty: "hard" })).toEqual([]);
  });

  it("searches course numbers as text alongside the selected filters", () => {
    const lesson4 = makeCard({
      id: "pycourse.04_dicts_lookup", type: "syntax_drill", domain: "python_basics",
      title: "04 · Dictionaries & Fast Lookup (Two Sum)", tags: ["lesson-04"], difficulty: "easy",
    });
    const lesson12 = makeCard({
      id: "pycourse.12_classes_recursion", type: "syntax_drill", domain: "python_basics",
      title: "12 · Classes, Nodes & Recursion (nonlocal)", tags: ["lesson-12"],
    });
    const lessons = [lesson4, lesson12];
    expect(filterCards(lessons, {}, { search: " 04 ", topicKey: "pycourse:part2" })).toEqual([lesson4]);
    expect(filterCards(lessons, {}, { search: "04", topicKey: "pycourse:part4" })).toEqual([]);
    expect(filterCards(lessons, {}, { search: "12" })).toEqual([lesson12]);
    expect(filterCards(lessons, {}, { search: "12", difficulty: "easy" })).toEqual([]);
  });

  it("matches Hot 100 numbers exactly and reserves #number for Hot 100", () => {
    const first = makeCard({ id: "algo.two_sum", type: "leetcode" });
    const eleventh = makeCard({ id: "algo.max_area", type: "leetcode", title: "Problem 11" });
    const other = makeCard({ id: "notes", tags: ["chapter-#1"] });
    const mixed = [first, eleventh, other];
    expect(filterCards(mixed, {}, { search: "1" })).toEqual([first, other]);
    expect(filterCards(mixed, {}, { search: "#1" })).toEqual([first]);
    expect(filterCards(mixed, {}, { search: "1", track: "hot100" })).toEqual([first]);
    expect(filterCards(mixed, {}, { search: "#1", track: "ai_coding" })).toEqual([]);
  });

  it("matches Hot 100 cards by both English and Chinese topic names", () => {
    const hashingCards = [
      makeCard({ id: "algo.two_sum", type: "leetcode", title: "Two Sum", domain: "algorithms" }),
      makeCard({ id: "algo.group_anagrams", type: "leetcode", title: "Group Anagrams", domain: "algorithms" }),
      makeCard({ id: "algo.longest_consecutive", type: "leetcode", title: "Longest Consecutive", domain: "algorithms" }),
      makeCard({ id: "algo.move_zeroes", type: "leetcode", title: "Move Zeroes", domain: "algorithms" }),
    ];
    const emptyMap = {};
    const enIds = filterCards(hashingCards, emptyMap, { search: "Hashing" }).map((c) => c.id).sort();
    const zhIds = filterCards(hashingCards, emptyMap, { search: "哈希" }).map((c) => c.id).sort();
    expect(enIds).toEqual(["algo.group_anagrams", "algo.longest_consecutive", "algo.two_sum"]);
    expect(zhIds).toEqual(enIds);
  });
});

it("keeps task-specific weaknesses local and does not infer a pass from review spacing", () => {
  const map = computeCardMasteryMap({
    cards: ["depth", "width"].map(id => makeCard({ id, skillIds: ["tree"] })),
    passedIds: [], studiedIds: ["width"], activeSessions: [],
    weaknesses: [{ skillId: "tree", taskKey: "depth", title: "Height", status: "confirmed" }],
    reviewItems: [{
      id: "width", cardId: "width", targetType: "card", status: "active",
      fsrsState: { due: "2027-02-01T00:00:00Z", reps: 1, scheduledDays: 8 },
    }],
    nowIso: "2027-01-24T00:00:00Z",
  });
  expect(map.depth?.status).toBe("weakness");
  expect(map.width).toMatchObject({ status: "studied", passed: false });
});
