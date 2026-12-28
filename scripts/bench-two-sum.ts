// Opt-in live benchmark. Uses the local ChatGPT subscription and synthetic input only.
import { createInitializedDb } from "../src/infrastructure/db/client";
import { syncContentDirectory } from "../src/infrastructure/content";
import { createAppContainer } from "../src/application/container";

if (!process.argv.includes("--live")) throw new Error("Pass --live to spend ChatGPT plan usage.");
const dbHandle = await createInitializedDb(":memory:");
try {
  const sync = await syncContentDirectory(dbHandle.db);
  if (!sync.ok) throw new Error("Seed failed");
  const { app } = await createAppContainer({ dbHandle });
  await app.updateSettings({
    privacyPolicy: "cloud_minimal", activeProviderId: "chatgpt",
    providers: [{
      kind: "chatgpt", providerId: "chatgpt", displayName: "ChatGPT subscription",
      baseUrl: "https://chatgpt.com", model: "default", tokenBudget: 6000,
      optedIn: true, optedInAt: null,
    }],
  });
  for (let i = 0; i < 3; i++) {
    for (const stream of i % 2 ? [false, true] : [true, false]) {
      const { session } = await app.startSession({ cardId: "algo.two_sum", mode: "practice" });
      let firstMs: number | undefined;
      const start = performance.now();
      const elapsed = () => Math.round(performance.now() - start);
      const result = await app.requestHint({
        sessionId: session.id, tier: "intuition",
        onText: stream ? () => { firstMs ??= elapsed(); } : undefined,
      });
      const totalMs = elapsed();
      const ok = !result.stale && !result.isFallback && (!stream || firstMs !== undefined);
      console.log({ stream, ok, firstMs: firstMs ?? totalMs, totalMs });
      if (!ok) { process.exitCode = 1; break; }
    }
    if (process.exitCode) break;
  }
} finally {
  dbHandle.close();
}
