import { hot100 } from "@/core/hot100";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import { cards, reviewItems } from "@/infrastructure/db/schema";
import {
  loadCheatsheets,
  resolveActiveCardSnapshot,
  syncContentDirectory,
} from "@/infrastructure/content";
import { RunnerResultSchema } from "@/core/contracts/runner";

let handles: BaguDbHandle[] = [];

afterEach(() => {
  for (const h of handles) {
    h.close();
  }
  handles = [];
});

const REPO_ROOT = process.cwd();
const CONTENT_ROOT = path.join(REPO_ROOT, "content");
const EVAL_FIXTURES_DIR = path.join(REPO_ROOT, "eval", "fixtures");
const RUNNER_PYTHON = path.join(REPO_ROOT, "runner", ".venv", "bin", "python");
const RUNNER_SCRIPT = path.join(REPO_ROOT, "runner", "execute.py");

describe("Hot 100 Seed Pack, Cheatsheets & Eval Fixtures", () => {
  it("syncs all 129 curated seed cards and 4+ cheatsheets cleanly", async () => {
    const handle = await createInitializedDb(":memory:");
    handles.push(handle);

    const report = await syncContentDirectory(handle.db, {
      contentRoot: CONTENT_ROOT,
      nowIso: "2026-12-28T05:00:00.000Z",
    });

    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.added).toBe(129);

    const allCards = await handle.db.select().from(cards);
    expect(allCards).toHaveLength(129);

    const countByType = allCards.reduce<Record<string, number>>((acc, card) => {
      acc[card.type] = (acc[card.type] ?? 0) + 1;
      return acc;
    }, {});
    expect(countByType).toEqual({
      ai_coding: 6,
      leetcode: 100,
      bagu: 6,
      syntax_drill: 17,
    });

    const pyCourseCards = allCards.filter(
      (c) => c.type === "syntax_drill" && c.domain === "python_basics",
    );
    expect(pyCourseCards).toHaveLength(12);
    expect(pyCourseCards.reduce((sum, c) => sum + c.timeBudgetMin, 0)).toBe(120);

    expect(new Set([...hot100.values()].map(p => p.number)).size).toBe(100);
    expect(new Set([...hot100.values()].map(p => p.topic)).size).toBe(17);
    for (const card of allCards.filter(c => c.type === "leetcode")) {
      expect(hot100.has(card.id)).toBe(true);
      expect(JSON.parse(card.tagsJson)).toContain("lc-" + hot100.get(card.id)!.number);
    }
    const attn = allCards.find((c) => c.id === "attention.self");
    expect(attn).toBeDefined();
    const attnSnap = await resolveActiveCardSnapshot(handle.db, "attention.self");
    expect(attnSnap?.payload.skill_ids).toContain("tensor.mask_broadcast");
    expect(attnSnap?.payload.fixtures.length).toBeGreaterThanOrEqual(3);
    expect(attnSnap?.payload.follow_up_prompts.length).toBeGreaterThanOrEqual(1);

    const ris = await handle.db.select().from(reviewItems);
    expect(ris).toHaveLength(129);

    const sheets = loadCheatsheets(CONTENT_ROOT);
    expect(sheets.length).toBeGreaterThanOrEqual(4);
    const sheetIds = sheets.map((s) => s.id);
    expect(sheetIds).toContain("numpy-tensor-ops");
    expect(sheetIds).toContain("python-collections-algo");
    expect(sheetIds).toContain("python-syntax-crash-course");
    expect(sheetIds).toContain("transformer-math-shapes");

    // Verify rescan is completely idempotent
    const rescan = await syncContentDirectory(handle.db, {
      contentRoot: CONTENT_ROOT,
      nowIso: "2026-12-28T06:00:00.000Z",
    });
    expect(rescan.ok).toBe(true);
    expect(rescan.unchanged).toBe(129);
    expect(rescan.added + rescan.updated + rescan.moved + rescan.archived + rescan.restored).toBe(0);
  });

  it("verifies every runnable seed card solution passes 100% of its fixtures on Python 3.12 runner", async () => {
    const handle = await createInitializedDb(":memory:");
    handles.push(handle);

    const report = await syncContentDirectory(handle.db, {
      contentRoot: CONTENT_ROOT,
    });
    expect(report.ok).toBe(true);

    const allCards = await handle.db.select().from(cards);
    let testedCount = 0;

    for (const card of allCards) {
      const snap = await resolveActiveCardSnapshot(handle.db, card.id);
      expect(snap).not.toBeNull();
      const payload = snap!.payload;
      if (payload.fixtures.length === 0) {
        continue;
      }

      testedCount += 1;
      const req = {
        code: payload.solution_code,
        entrypoint: payload.entrypoint!,
        timeout_ms: 5000,
        max_output_bytes: 65536,
        seed: 0,
        required_modules: [],
        fixtures: payload.fixtures.map((fx) => ({
          id: fx.id,
          name: fx.name,
          args: fx.args,
          kwargs: fx.kwargs,
          expected: fx.expected ?? null,
          comparator_id: fx.comparator_id,
          comparator_config: fx.comparator_config,
          requires_torch: fx.requires_torch,
          input_backend: fx.input_backend,
          seed: fx.seed ?? null,
        })),
      };

      const proc = spawnSync(RUNNER_PYTHON, [RUNNER_SCRIPT], {
        input: JSON.stringify(req),
        encoding: "utf8",
        timeout: 15000,
      });

      expect(proc.status, `Runner process failed for ${card.id}: ${proc.stderr}`).toBe(0);
      const parsed = RunnerResultSchema.safeParse(JSON.parse(proc.stdout));
      expect(parsed.success, `Invalid runner output for ${card.id}`).toBe(true);
      if (parsed.success) {
        expect(
          parsed.data.verdict,
          `Seed card ${card.id} solution failed: ${JSON.stringify(parsed.data.cases)} / ${parsed.data.error ?? ""}`,
        ).toBe("AC");
      }
    }

    // 6 AI coding + 100 LeetCode + 5 Syntax drills + 12 Python 2h course lessons = 123 runnable cards
    expect(testedCount).toBe(123);
  }, 180_000);

  it("includes all required ADR-0007 evaluation regression fixtures", () => {
    const files = fs
      .readdirSync(EVAL_FIXTURES_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort();

    expect(files).toEqual([
      "fabricated-evidence-rejection.json",
      "repeated-syntax-lookup-no-weakness.json",
      "skipped-probe-unassessed.json",
      "valid-multi-criterion-pass.json",
      "zero-denominator-transfer.json",
    ]);

    for (const file of files) {
      const parsed = JSON.parse(
        fs.readFileSync(path.join(EVAL_FIXTURES_DIR, file), "utf8"),
      ) as Record<string, unknown>;
      expect(typeof parsed.fixture_id).toBe("string");
      expect(typeof parsed.category).toBe("string");
      expect(typeof parsed.description).toBe("string");
    }
  });
});
