import path from "node:path";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { adaptSessionDetail, sessionSnapshot } from "@/app/api/_lib/adapters";
import { createAppContainer } from "@/application/container";
import { setupHarness } from "../core/harness";
import {
  findPreferredCardForSkill,
  resolveDrillMatchesForSkills,
  scopeSnapshotForReviewItem,
} from "@/application/weakness-enrollment";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import { createRepositoryBundle } from "@/infrastructure/db/repositories";
import { resolveActiveCardSnapshot, syncContentDirectory } from "@/infrastructure/content";
import { buildFallbackExaminerResponse } from "@/infrastructure/llm/examiner";

let handle: BaguDbHandle;
beforeAll(async () => {
  handle = await createInitializedDb(":memory:");
  const report = await syncContentDirectory(handle.db, { contentRoot: path.resolve("content") });
  expect(report.errors).toEqual([]);
});
afterAll(() => handle.close());

async function snapshot(id: string) {
  const result = await resolveActiveCardSnapshot(handle.db, id);
  if (!result) throw new Error("Missing seed card " + id);
  return result;
}

const coding = {
  mode: "practice",
  stage: "CODING",
  pausedFromStage: null,
  endReason: null,
} as const;

describe("Guided lessons and independent practice", () => {
  it("keeps targeted answers out of the practice task and session details", async () => {
    const { app, repos, wholeCardItem, dbHandle } = await setupHarness();
    try {
      const item = {
        ...wholeCardItem, id: "targeted-item", taskKey: "targeted.scaling",
        targetType: "skill_task" as const, skillId: "attention.scaling",
        prompt: "Explain scaling.", successCondition: "PRIVATE STRATEGY",
      };
      await repos.reviewItems.upsert(item);
      const start = await app.startSession({ cardId: item.cardId, mode: "practice", reviewItemId: item.id });
      expect(start.snapshot.payload.prompt_markdown).toContain(item.prompt);
      expect(start.snapshot.payload.prompt_markdown).not.toContain(item.successCondition);
      expect(start.snapshot.payload.time_budget_min).toBe(3);
      const detail = await app.getSessionDetail(start.session.id);
      const ui = adaptSessionDetail(detail, { privacyPolicy: "local_only", vimEnabled: false, cheatsheets: [] });
      expect(ui?.reviewItem?.id).toBe(item.id);
      expect(JSON.stringify(ui)).not.toContain(item.successCondition);
      expect(detail.reviewItem?.successCondition).toBe(item.successCondition);
    } finally {
      dbHandle.close();
    }
  });

  it("keeps hidden example values out of starter data and handles CRLF lesson headings", async () => {
    const source = structuredClone(await snapshot("pycourse.04_dicts_lookup"));
    source.payload.prompt_markdown = source.payload.prompt_markdown.replaceAll("\n", "\r\n");
    source.payload.fixtures.push({
      ...source.payload.fixtures[0]!, id: "private", name: "Hidden sample", is_hidden: true,
      args: ["PRIVATE INPUT"], expected: "PRIVATE OUTPUT",
    });
    const { payload } = sessionSnapshot(coding, source);
    expect(payload.prompt_markdown).toContain("## Task");
    expect(payload.prompt_markdown).not.toContain("Walk through a pair");
    expect(payload.fixtures.at(-1)?.is_hidden).toBe(true);
    expect(JSON.stringify(payload)).not.toContain("PRIVATE");
    expect(source.payload.fixtures.at(-1)?.expected).toBe("PRIVATE OUTPUT");
  });

  it("reuses a paused coding attempt but skips a newer revealed draft for independent practice", async () => {
    const { app, clock, wholeCardItem, dbHandle } = await setupHarness();
    try {
      const card = { cardId: wholeCardItem.cardId, mode: "practice" as const };
      const first = await app.startSession(card);
      await app.checkpointDraft({ sessionId: first.session.id, draftCode: "# saved" });
      await app.pauseSession({ sessionId: first.session.id });
      clock.advanceMinutes(1);
      const revealed = await app.startSession(card);
      await app.giveUp({ sessionId: revealed.session.id });
      const next = await app.startSession({ ...card, reuseDraft: "independent" });
      expect(next.session.id).toBe(first.session.id);
      expect(next.session.draftCode).toBe("# saved");
      const ordinary = await app.startSession({ ...card, reuseDraft: true });
      expect(ordinary.session.id).toBe(revealed.session.id);
    } finally {
      dbHandle.close();
    }
  });

  it("resumes only an unaided draft with the requested practice settings", async () => {
    const { app, clock, repos, wholeCardItem } = await setupHarness();
    const card = {
      cardId: wholeCardItem.cardId, mode: "practice", assistLevel: "L2", strictness: "standard",
    } as const;
    const clean = await app.startSession(card);
    const resume = () => app.startSession({ ...card, reuseDraft: "independent" });
    for (const eventType of ["hint_request", "syntax_lookup"] as const) {
      clock.advanceMinutes(1);
      const { session } = await app.startSession(card);
      await app.recordObservation({ sessionId: session.id, eventType });
      if (eventType === "syntax_lookup") await repos.observations.softDeleteBySession(session.id);
      expect((await resume()).session.id).toBe(clean.session.id);
    }

    clock.advanceMinutes(1);
    const guided = await app.startSession({ ...card, assistLevel: "L1" });
    expect((await resume()).session.id).toBe(clean.session.id);
    await app.checkpointDraft({ sessionId: guided.session.id, assistLevel: "L2" });
    expect((await resume()).session.id).toBe(clean.session.id);
    clock.advanceMinutes(1);
    await app.startSession({ ...card, assistLevel: "L3" });
    await app.startSession({ ...card, parentSessionId: clean.session.id });
    clock.advanceMinutes(1);
    const pressure = await app.startSession({ ...card, strictness: "pressure" });
    expect((await resume()).session.id).toBe(clean.session.id);
    expect((await app.startSession({ ...card, reuseDraft: true })).session.id).toBe(pressure.session.id);

    await app.recordObservation({ sessionId: clean.session.id, eventType: "hint_request" });
    const previous = await app.listActiveDrafts();
    const fresh = await resume();
    expect(previous.some(draft => draft.id === fresh.session.id)).toBe(false);
    expect(fresh.session).toMatchObject(card);
  });

  it("retains each lesson's task, examples and interface while hiding the worked steps", async () => {
    const cards = await createRepositoryBundle(handle.db).cards.list();
    const lessons = cards.filter(card => card.domain === "python_basics");
    expect(lessons).toHaveLength(12);
    for (const { id } of lessons) {
      const source = await snapshot(id);
      const { payload } = sessionSnapshot(coding, source);
      expect(payload.prompt_markdown, id).toContain("## Task");
      expect(payload.prompt_markdown, id).toContain(payload.entrypoint);
      expect(payload.prompt_markdown, id).toContain("Example");
      expect(payload.prompt_markdown, id).not.toMatch(/Syntax Quick Reference|```python|defaultdict|bisect_left/);
      expect(payload.starter_code, id).toContain("def " + payload.entrypoint + "(");
      expect(payload.starter_code, id).not.toMatch(/"""|#|import /);
      expect(payload.rubric, id).toEqual([]);
      expect(payload.hints, id).toEqual([]);
      const guided = sessionSnapshot({ ...coding, mode: "learning" }, source);
      expect(guided.payload.prompt_markdown, id).toContain("Syntax Quick Reference");
      expect(guided.payload.prompt_markdown, id).toContain("```python");
      expect(guided.payload.rubric.length, id).toBeGreaterThan(0);
    }
  });

  it("keeps the strategy and model answer private across follow-up and pause without changing the pinned snapshot", async () => {
    const source = await snapshot("algo.two_sum");
    for (const stage of ["CODING", "FOLLOW_UP"] as const) {
      for (const attempt of [
        { ...coding, stage },
        { ...coding, stage: "PAUSED", pausedFromStage: stage } as const,
      ]) {
        const { payload } = sessionSnapshot(attempt, source);
        expect(payload.rubric).toEqual([]);
        expect(payload.hints).toEqual([]);
        expect(payload.follow_up_prompts).toEqual([]);
        expect(payload.solution_code).toBe("");
        expect(payload.prompt_markdown).toBe(source.payload.prompt_markdown);
      }
    }
    for (const stage of ["GUIDED_REVIEW", "DEBRIEF", "COMPLETED"] as const) {
      const { payload } = sessionSnapshot({ ...coding, stage }, source);
      expect(payload.rubric.map(item => item.skill_id)).toEqual(["algo.hash", "python.dicts_lookup"]);
      expect(payload.follow_up_prompts[0]).toContain("[3, 3]");
      expect(payload.solution_code).toContain("seen");
    }
  });

  it("progresses from the original Two Sum intuition to lookup and duplicate handling offline", async () => {
    const { app } = await createAppContainer({ dbHandle: handle });
    const { session, snapshot } = await app.startSession({ cardId: "algo.two_sum", mode: "practice", assistLevel: "L2" });
    const tiers = ["intuition", "key_api", "pseudocode"] as const;
    for (const tier of tiers) {
      const hint = await app.requestHint({ sessionId: session.id, tier });
      expect(hint.message?.hintTier).toBe(tier);
      expect(hint.observation?.eventType).toBe("hint_request");
      expect(JSON.parse(hint.observation!.payloadJson)).toMatchObject({ tier, messageId: hint.message!.id });
    }
    const detail = await app.getSessionDetail(session.id);
    const hints = detail.messages.filter(message => message.hintTier);
    expect(hints.map(message => message.hintTier)).toEqual(tiers);
    const [intuition, api, steps] = hints.map(message => message.content);
    expect(intuition).toBe("Keep earlier positions keyed by value. Look for the complement before inserting the current value.");
    expect(api).toMatch(/dictionary/i);
    expect(api).toMatch(/complement.*before.*insert/i);
    expect(steps).toMatch(/complement[\s\S]+store/i);
    expect(steps).toMatch(/equal values|duplicate/i);
    for (const hint of [api, steps]) {
      expect(hint).not.toMatch(/broadcast|masking|axis|def two_sum|seen\[|lc_1_/i);
      expect(hint).not.toContain(snapshot.payload.solution_code);
    }
    expect(detail.session).toMatchObject({ stage: "CODING", solutionExposed: false, snapshotDigest: snapshot.digest });
  });

  it.each([
    ["algo.two_sum", /complement before inserting/],
    ["algo.group_anagrams", /signature stays unchanged/],
    ["attention.self", /broadcasting/],
  ] as const)("uses the original rubric when a pinned %s snapshot lacks an authored tier", async (cardId, expected) => {
    const { payload } = await snapshot(cardId);
    for (const tier of ["key_api", "pseudocode"] as const) {
      const reply = buildFallbackExaminerResponse({
        sessionId: "pinned", stage: "CODING", strictness: "standard", requestedHintTier: tier,
        cardTitle: payload.title, promptMarkdown: payload.prompt_markdown, rubricSummary: payload.rubric,
        recentMessages: [], confirmedGapSummaries: [], probeCountSoFar: 0,
      });
      expect(reply).toMatchObject({ isFallback: true, hintTier: tier });
      expect(reply.message).toMatch(expected);
      if (payload.type === "leetcode") expect(reply.message).not.toMatch(/broadcast|masking|axis/i);
    }
  });

  it("attaches separate evidence to skills used across lessons and related problems", async () => {
    for (const [id, skillId, otherId] of [
      ["pycourse.04_dicts_lookup", "python.dicts_lookup", "algo.two_sum"],
      ["pycourse.09_collections_counter", "python.sorting_lambda", "pycourse.08_sorting_lambda"],
      ["pycourse.11_heapq_bisect", "algo.heap_topk", "drill.python_heapq_top_k"],
      ["pycourse.12_classes_recursion", "algo.tree", "algo.max_depth"],
    ] as const) {
      const current = (await snapshot(id)).payload;
      const other = (await snapshot(otherId)).payload;
      expect(current.rubric.map(c => c.skill_id)).toContain(skillId);
      expect(other.rubric.map(c => c.skill_id)).toContain(skillId);
      if (id !== "pycourse.04_dicts_lookup") {
        expect(new Set(current.rubric.map(c => c.skill_id)).size).toBeGreaterThan(1);
      }
    }
  });

  it("prefers a real three-minute exercise and keeps its complete question when checking just one skill", async () => {
    const repos = createRepositoryBundle(handle.db);
    const cards = await repos.cards.list();
    const source = await snapshot("drill.python_count_pairs");
    const item = await repos.reviewItems.findActiveByTaskKey(source.payload.task_key);
    const lesson = await repos.cards.findById("pycourse.04_dicts_lookup");
    const candidates = [lesson!, ...cards];
    expect(source.payload.time_budget_min).toBe(3);
    expect(source.payload.skill_ids).toEqual(["python.dicts_lookup", "python.collections_mapping"]);
    expect(source.payload.fixtures).toEqual(expect.arrayContaining([
      expect.objectContaining({ args: [[3, 3, 3], 6], expected: 3 }),
      expect.objectContaining({ args: [[1, 5, 1, 5], 6], expected: 4 }),
    ]));
    for (const skillId of source.payload.skill_ids) {
      expect(findPreferredCardForSkill(candidates, skillId)?.id).toBe(source.cardId);
      expect(resolveDrillMatchesForSkills(candidates, [skillId])[skillId]?.cardId).toBe(source.cardId);
      const focused = scopeSnapshotForReviewItem(source, { ...item!, skillId, targetType: "skill_task" });
      expect(focused.payload.prompt_markdown).toContain("count_pairs");
      expect(focused.payload.rubric.map(c => c.skill_id)).toEqual([skillId]);
    }
    expect(source.payload.rubric).toHaveLength(2);
    expect(resolveDrillMatchesForSkills([lesson!], ["python.dicts_lookup"])).toEqual({});
  });

  it("keeps the lesson budget and task for a targeted check on a longer exercise", async () => {
    const source = await snapshot("pycourse.11_heapq_bisect");
    const item = await createRepositoryBundle(handle.db).reviewItems.findActiveByTaskKey(source.payload.task_key);
    const scoped = scopeSnapshotForReviewItem(source, { ...item!, skillId: "algo.heap_topk", targetType: "skill_task" });
    const { payload } = sessionSnapshot(coding, scoped);
    expect(scoped.payload.rubric.map(c => c.skill_id)).toEqual(["algo.heap_topk"]);
    expect(payload.time_budget_min).toBe(10);
    expect(payload.prompt_markdown).toContain("kth_smallest_and_insert_pos");
    expect(payload.prompt_markdown).not.toContain("bisect_left");
  });

  it("never asks for an algorithm trace that can only exercise an empty-input guard", async () => {
    const cards = await createRepositoryBundle(handle.db).cards.list();
    for (const { id } of cards.filter(card => card.type === "leetcode")) {
      const { fixtures, follow_up_prompts } = (await snapshot(id)).payload;
      if (fixtures[1]?.args.length && fixtures[1].args.every(arg => arg === "" || (Array.isArray(arg) && !arg.length))) {
        expect(follow_up_prompts[0], id).toBeTruthy();
        expect(follow_up_prompts[0], id).not.toContain("on the second example");
      }
    }
  });
});
