import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveTransitionAfterSubmit, targetProbesForStrictness } from "@/core/session";
import { ExaminerAdapter, OutboundLlmClient } from "@/infrastructure/llm";
import type { CardRecord, CardSnapshotRecord } from "@/core/contracts";
import { makeExaminerRequest } from "../llm/requests";
import { setupHarness } from "./harness";

afterEach(() => {
  vi.restoreAllMocks();
});

async function seedBaguCard(appHarness: Awaited<ReturnType<typeof setupHarness>>) {
  const nowIso = "2026-12-29T00:00:00.000Z";
  const snapshot: CardSnapshotRecord = {
    digest: "snap_bagu_kv_cache_v1",
    cardId: "bagu.kv_cache",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "ch_bagu_1",
    rubricHash: "rh_bagu_1",
    fixturesHash: "fh_bagu_1",
    createdAt: nowIso,
    payload: {
      card_id: "bagu.kv_cache",
      content_revision: 1,
      rubric_revision: 1,
      type: "bagu",
      title: "KV Cache Mechanics",
      domain: "inference",
      difficulty: "medium",
      task_key: "bagu.kv_cache",
      skill_ids: ["attention.scaling"],
      prompt_markdown: "Explain how KV cache reduces decode complexity.",
      starter_code: "",
      solution_code: "",
      cheatsheet_refs: [],
      time_budget_min: 10,
      hints: [],
      follow_up_prompts: ["Probe A", "Probe B", "Probe C", "Probe D"],
      fixtures: [],
      rubric: [
        {
          id: "r1",
          skill_id: "attention.scaling",
          required: true,
          title: "Complexity",
          description: "",
          criteria: ["Contrast O(n) vs O(n^2) per step."],
        },
      ],
    },
  };
  const card: CardRecord = {
    id: "bagu.kv_cache",
    slug: "kv-cache",
    type: "bagu",
    title: "KV Cache Mechanics",
    domain: "inference",
    difficulty: "medium",
    tags: ["llm"],
    source: "seed",
    taskKey: "bagu.kv_cache",
    contentPath: "content/bagu/kv-cache.md",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: snapshot.contentHash,
    rubricHash: snapshot.rubricHash,
    fixturesHash: snapshot.fixturesHash,
    activeSnapshotDigest: snapshot.digest,
    timeBudgetMin: 10,
    skillIds: ["attention.scaling"],
    cheatsheetRefs: [],
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: nowIso,
  };
  await appHarness.repos.cards.upsert(card);
  await appHarness.repos.skills.replaceCardSkills(card.id, card.skillIds);
  await appHarness.repos.snapshots.insertIfAbsent(snapshot);
  return card;
}

describe("strictness-driven probe rounds", () => {
  it("maps strictness levels to target probe counts and honors suggestedAction", () => {
    expect(targetProbesForStrictness("gentle")).toBe(2);
    expect(targetProbesForStrictness("standard")).toBe(3);
    expect(targetProbesForStrictness("pressure")).toBe(4);

    // Early convergence in round 1 from PROMPT
    expect(resolveTransitionAfterSubmit("bagu", "PROMPT", 1, 3, "ready_for_checklist")).toBe(
      "CHECKLIST_DIFF",
    );
    expect(resolveTransitionAfterSubmit("bagu", "PROMPT", 1, 4, "ready_for_debrief")).toBe(
      "DEBRIEF",
    );
    // Strictness threshold progression
    expect(resolveTransitionAfterSubmit("bagu", "DRILL_DOWN", 2, 3, "continue")).toBe("DRILL_DOWN");
    expect(resolveTransitionAfterSubmit("bagu", "DRILL_DOWN", 3, 3, "continue")).toBe(
      "CHECKLIST_DIFF",
    );
    // FOLLOW_UP early convergence
    expect(resolveTransitionAfterSubmit("ai_coding", "FOLLOW_UP", 1, 2, "ready_for_debrief")).toBe(
      "DEBRIEF",
    );
  });

  it("parses [[READY_FOR_CHECKLIST]] marker from online examiner responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          message: {
            content: "Clear explanation covering both mechanisms. [[READY_FOR_CHECKLIST]]",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const examiner = new ExaminerAdapter(
      new OutboundLlmClient({
        endpoint: {
          kind: "local_ollama",
          baseUrl: "http://127.0.0.1:11434",
          model: "qwen2.5-coder:7b",
        },
      }),
    );
    const resp = await examiner.respond(
      makeExaminerRequest({ stage: "PROMPT", strictness: "pressure", probeCountSoFar: 1 }),
      { effectivePolicy: "local_only" },
    );
    expect(resp.isFallback).toBe(false);
    expect(resp.suggestedAction).toBe("ready_for_checklist");
    expect(resp.message).toBe("Clear explanation covering both mechanisms.");
  });

  it.each([
    { strictness: "gentle" as const, expectedRounds: 2 },
    { strictness: "standard" as const, expectedRounds: 3 },
    { strictness: "pressure" as const, expectedRounds: 4 },
  ])("drives bagu session transition in $expectedRounds rounds for $strictness without dangling follow-up", async ({
    strictness,
    expectedRounds,
  }) => {
    const harness = await setupHarness();
    const baguCard = await seedBaguCard(harness);
    const { session } = await harness.app.startSession({
      cardId: baguCard.id,
      mode: "practice",
      strictness,
    });

    for (let round = 1; round < expectedRounds; round++) {
      const res = await harness.app.submitAnswer({
        sessionId: session.id,
        answer: `Answer round ${round}`,
      });
      expect(res.session.stage).toBe("DRILL_DOWN");
      expect(res.examinerMessage).not.toBeNull();
    }

    const finalRes = await harness.app.submitAnswer({
      sessionId: session.id,
      answer: `Final answer round ${expectedRounds}`,
    });
    expect(finalRes.session.stage).toBe("CHECKLIST_DIFF");
    expect(finalRes.examinerMessage).toBeNull();
  });

  it("allows early convergence in round 1 when online examiner returns ready_for_checklist", async () => {
    const harness = await setupHarness({
      examiner: {
        async respond() {
          return {
            message: "Solid coverage of KV cache complexity and memory trade-offs.",
            hintTier: null,
            suggestedAction: "ready_for_checklist",
            model: "test-online-model",
            promptVersion: "v1",
            isFallback: false,
          };
        },
      },
    });
    const baguCard = await seedBaguCard(harness);
    const { session } = await harness.app.startSession({
      cardId: baguCard.id,
      mode: "practice",
      strictness: "pressure",
    });

    const first = await harness.app.submitAnswer({
      sessionId: session.id,
      answer: "Complete thorough answer covering everything.",
    });
    expect(first.session.stage).toBe("CHECKLIST_DIFF");
    expect(first.examinerMessage?.content).toContain("Solid coverage");
  });

  it("prevents emitting a follow-up question when coding FOLLOW_UP falls back straight to DEBRIEF", async () => {
    const harness = await setupHarness({
      examiner: {
        async respond() {
          return {
            message: "Probe 2/2: Should not appear when debrief opens!",
            hintTier: null,
            suggestedAction: "continue",
            model: "offline-fallback",
            promptVersion: "v1",
            isFallback: true,
          };
        },
      },
    });
    const { session } = await harness.app.startSession({
      cardId: "attention.self",
      mode: "practice",
    });
    await harness.app.runCode({ sessionId: session.id, code: "pass" });
    const res = await harness.app.submitAnswer({
      sessionId: session.id,
      answer: "My explanation.",
    });
    expect(res.session.stage).toBe("DEBRIEF");
    expect(res.examinerMessage).toBeNull();
  });
});
