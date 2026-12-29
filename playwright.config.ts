import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";

const port = 3197;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  use: {
    baseURL,
    viewport: { width: 1536, height: 960 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    channel: !process.env.CI && existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined,
  },
  webServer: {
    command: `node --import tsx e2e/seed.ts && next start -H 127.0.0.1 -p ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      BAGU_DB_PATH: path.resolve(".next", `e2e-${randomUUID()}.db`),
      BAGU_LLM_BASE_URL: "",
      BAGU_LLM_API_KEY: "",
      BAGU_CLAUDE_BIN: path.resolve("e2e/assistant.mjs"),
      BAGU_CODEX_BIN: path.resolve("e2e/assistant.mjs"),
    },
  },
});
