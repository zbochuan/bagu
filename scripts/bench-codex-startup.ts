// Measure the same cold handshake used for hints. Stop before starting any turn.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { subscriptionStatus } from "../src/infrastructure/llm/subscription-login";
import { codexStream } from "../src/infrastructure/llm/codex-stream";

for (let i = 0; i < 5; i++) {
  const start = performance.now();
  const status = await subscriptionStatus("chatgpt");
  const cliStatusMs = Math.round(performance.now() - start);
  const dir = await mkdtemp(join(tmpdir(), "bagu-startup-"));
  const stop = new Error("Handshake complete");
  try {
    await codexStream(dir, [], "default", AbortSignal.timeout(30000), () => {}, (startup, thread) => {
      console.log({ status, cliStatusMs, startupMs: Math.round(startup), threadMs: Math.round(thread) });
      throw stop;
    });
  } catch (error) {
    if (error !== stop) {
      console.log({ status, cliStatusMs, handshake: "failed" });
      process.exitCode = 1;
      break;
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
