import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { stringify } from "yaml";
import { createAppContainer } from "@/application/container";
import { parseCardMarkdown } from "@/core/content/parser";
import { syncContentDirectory } from "@/infrastructure/content";
import { setupEnv } from "./sync-fixtures";

const drill = "syntax-drills/python-heapq-top-k.md";
const sheet = "cheatsheets/python-collections-algo.md";

it.each(["current", "pinned"] as const)("guides the %s heapq drill offline and records both hints", async revision => {
  const { contentRoot, handle } = await setupEnv();
  const source = fs.readFileSync(path.join("content", drill), "utf8");
  const parsed = parseCardMarkdown(source, drill);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  fs.mkdirSync(path.join(contentRoot, "syntax-drills"));
  fs.copyFileSync(path.join("content", sheet), path.join(contentRoot, sheet));
  async function sync(markdown: string) {
    fs.writeFileSync(path.join(contentRoot, drill), markdown);
    const report = await syncContentDirectory(handle.db, { contentRoot });
    expect(report.errors).toEqual([]);
  }

  const pinned = revision === "pinned";
  const { frontmatter, bodyMarkdown } = parsed.card;
  const original = {
    ...frontmatter, content_revision: 1,
    hints: frontmatter.hints.filter(h => h.tier === "key_api"),
  };
  await sync(pinned ? `---\n${stringify(original)}---\n${bodyMarkdown}` : source);
  const { app } = await createAppContainer({ dbHandle: handle });
  const { session, snapshot } = await app.startSession({ cardId: "drill.python_heapq_top_k", mode: "practice" });
  if (pinned) await sync(source);

  const api = await app.requestHint({ sessionId: session.id, tier: "key_api" });
  expect(api.message?.content).toBe("heapq.heappush, heapq.heapreplace, or heapq.nlargest(k, nums).");
  const steps = await app.requestHint({ sessionId: session.id, tier: "pseudocode" });
  const hint = steps.message?.content;
  expect(hint).toMatch(/min-heap/i);
  expect(hint).toMatch(/k <= 0/);
  expect(hint).toMatch(/up to `?k`?/i);
  expect(hint).toMatch(/duplicate/i);
  expect(hint).toMatch(/descending/i);
  expect(hint).not.toMatch(/broadcast|mask|axis|reduction|def top_k|heapq\.|return sorted/i);
  expect(steps.isFallback).toBe(pinned);
  const detail = await app.getSessionDetail(session.id);
  expect(detail.snapshot).toMatchObject({ digest: snapshot.digest, contentRevision: pinned ? 1 : 2, rubricRevision: 1 });
  expect(detail.session).toMatchObject({ solutionExposed: false, stage: "CODING" });
  expect(detail.messages.map(m => m.hintTier)).toEqual(["key_api", "pseudocode"]);
  expect(detail.observations.filter(o => o.eventType === "hint_request").map(o => JSON.parse(o.payloadJson)))
    .toMatchObject([{ tier: "key_api", messageId: api.message!.id }, { tier: "pseudocode", messageId: steps.message!.id }]);
});
