import { expect, it, vi } from "vitest";
import type { BaguApplication } from "@/application";
import { setupHarness } from "../core/harness";
import { makeRequest } from "./request-helpers";
import { GET } from "@/app/api/history/activity/route";

let app: BaguApplication;
vi.mock("@/application", async importOriginal => ({
  ...await importOriginal<typeof import("@/application")>(),
  getAppContainer: async () => ({ app }),
}));

const path = "/api/history/activity";
const from = "2026-12-28T05:00:00Z";
const end = Date.parse(from) + 186 * 86_400_000;

it("guards activity reads and accepts only positive UTC intervals up to 186 days", async () => {
  app = (await setupHarness()).app;
  const blocked = await GET(makeRequest(path, { host: "other.invalid" }));
  expect(blocked.status).toBe(403);
  for (const query of [
    "", "from=" + from, "to=" + from,
    "from=garbage&to=" + from, "from=2026-02-30T00:00:00Z&to=2026-03-03T00:00:00Z",
    "from=2026-12-28T00:00:00&to=" + from,
    "from=" + from + "&to=" + from,
    "from=" + from + "&to=2026-12-28T04:59:59Z",
    "from=" + from + "&to=" + new Date(end + 1).toISOString(),
  ]) {
    const response = await GET(makeRequest(path + "?" + query));
    expect(response.status, query).toBe(400);
  }
});

it("returns only public study summaries with an inclusive start and exclusive end", async () => {
  const harness = await setupHarness();
  app = harness.app;
  const cardId = "attention.self";
  const create = async () => {
    const { session } = await app.startSession({ cardId, mode: "learning" });
    await harness.repos.sessions.insert({
      ...session, id: "done_" + session.id, stage: "COMPLETED", endedAt: harness.clock.nowIso(),
      draftAnswer: "private answer", draftCode: "private code", elapsedSeconds: 42,
    });
    return "done_" + session.id;
  };
  const sessionId = await create();
  harness.clock.advanceDays(186);
  await create();
  const query = new URLSearchParams({ from, to: new Date(end).toISOString() });
  const response = await GET(makeRequest(path + "?" + query));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ activity: [{
    sessionId, cardId, cardTitle: "Scaled Dot-Product Self-Attention", cardType: "ai_coding",
    mode: "learning", elapsedSeconds: 42, endedAt: new Date(from).toISOString(),
    solutionExposed: false, independentPass: false,
  }] });
});
