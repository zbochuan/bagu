import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  PythonRunner,
  buildSanitizedRunnerEnv,
} from "@/infrastructure/runner/python-runner";

import { makeRequest } from "./request";

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

describe("PythonRunner supervisor (WS-B Part 2)", () => {
  const runner = new PythonRunner({ maxConcurrent: 2 });

  it("terminates timed-out process group including spawned grandchild process", async () => {
    const fastKillRunner = new PythonRunner({
      maxConcurrent: 2,
      startupGraceMs: 400,
    });

    const res = await fastKillRunner.execute(
      makeRequest({
        timeout_ms: 250,
        code: `
import subprocess, sys, time
def spin():
    p = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    print(f"CHILD_PID={p.pid}", flush=True)
    p.wait()
    return 0
`,
        entrypoint: "spin",
        fixtures: [
          {
            id: "tle-pg",
            name: "process group kill",
            args: [],
            kwargs: {},
            expected: 0,
            comparator_id: "exact_equal",
            comparator_config: {},
            requires_torch: false,
          },
        ],
      }),
    );

    expect(res.verdict).toBe("TLE");

    // Also test Python-level TLE on a pure CPU loop
    const cpuTle = await runner.execute(
      makeRequest({
        timeout_ms: 200,
        code: "def spin():\n    while True:\n        pass",
        entrypoint: "spin",
        fixtures: [
          {
            id: "tle-cpu",
            name: "cpu loop",
            args: [],
            kwargs: {},
            expected: 0,
            comparator_id: "exact_equal",
            comparator_config: {},
            requires_torch: false,
          },
        ],
      }),
    );
    expect(cpuTle.verdict).toBe("TLE");

    // Verify grandchild spawned by a script that exits early is also reaped by exit handler
    const orphanRes = await runner.execute(
      makeRequest({
        code: `
import subprocess, sys
def spawn_and_return():
    p = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    return p.pid
`,
        entrypoint: "spawn_and_return",
        fixtures: [
          {
            id: "orphan-pid",
            name: "capture child pid",
            args: [],
            kwargs: {},
            expected: -1,
            comparator_id: "exact_equal",
            comparator_config: {},
            requires_torch: false,
          },
        ],
      }),
    );
    expect(orphanRes.verdict).toBe("WA");
    const match = /actual=(\d+)/.exec(orphanRes.cases[0]?.message ?? "");
    expect(match).not.toBeNull();
    const childPid = Number(match![1]);
    // Give kernel a brief moment to reap SIGKILLed process.
    await new Promise((r) => setTimeout(r, 100));
    expect(isPidAlive(childPid)).toBe(false);
  });

  it("supports AbortSignal cancellation", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 150);

    const res = await runner.execute(
      makeRequest({
        timeout_ms: 10_000,
        code: "import time\ndef block():\n    time.sleep(20)\n    return 1",
        entrypoint: "block",
        fixtures: [
          {
            id: "abort-1",
            name: "cancel",
            args: [],
            kwargs: {},
            expected: 1,
            comparator_id: "exact_equal",
            comparator_config: {},
            requires_torch: false,
          },
        ],
      }),
      controller.signal,
    );

    expect(res.verdict).toBe("RUNNER_ERROR");
    expect(res.error?.toLowerCase()).toContain("cancel");
  });

  it("strips API keys and secrets from subprocess environment and isolates temp cwd", async () => {
    const secretRunner = new PythonRunner({
      sourceEnv: {
        ...process.env,
        OPENAI_API_KEY: "sk-test-secret-123",
        ANTHROPIC_API_KEY: "sk-ant-secret-456",
        GEMINI_API_KEY: "AIza-secret-789",
        SECRET_TOKEN: "top-secret-token",
        MY_DATABASE_URL: "postgres://user:pass@localhost/db",
      },
      extraEnvAllowlist: ["SECRET_TOKEN", "OPENAI_API_KEY", "BAGU_SAFE_FLAG"],
    });

    const sanitized = buildSanitizedRunnerEnv(
      "/tmp/fake-dir",
      7,
      {
        PATH: "/usr/bin:/bin",
        OPENAI_API_KEY: "sk-nope",
        SECRET_TOKEN: "nope",
        BAGU_SAFE_FLAG: "allowed",
      },
      ["SECRET_TOKEN", "OPENAI_API_KEY", "BAGU_SAFE_FLAG"],
    );
    expect(sanitized.OPENAI_API_KEY).toBeUndefined();
    expect(sanitized.SECRET_TOKEN).toBeUndefined();
    expect(sanitized.BAGU_SAFE_FLAG).toBe("allowed");

    const stdoutRes = await secretRunner.execute(
      makeRequest({
        code: `
import json, os
def inspect_env():
    keys = sorted(os.environ.keys())
    leaked = [k for k in keys if any(s in k.upper() for s in ("OPENAI", "ANTHROPIC", "GEMINI", "SECRET", "TOKEN", "API_KEY", "DATABASE_URL"))]
    with open("scratch.txt", "w") as f:
        f.write("temp")
    print(json.dumps({"leaked": leaked, "cwd": os.getcwd(), "home": os.environ.get("HOME", "")}))
    return len(leaked)
`,
        entrypoint: "inspect_env",
        fixtures: [
          {
            id: "env-2",
            name: "zero leaked secrets",
            args: [],
            kwargs: {},
            expected: 0,
            comparator_id: "exact_equal",
            comparator_config: {},
            requires_torch: false,
          },
        ],
      }),
    );
    expect(stdoutRes.verdict).toBe("AC");
    const info = JSON.parse(stdoutRes.stdout) as { leaked: string[]; cwd: string; home: string };
    expect(info.leaked).toEqual([]);
    expect(info.cwd).not.toBe(process.cwd());
    expect(info.cwd.startsWith(os.tmpdir()) || info.cwd.startsWith("/private" + os.tmpdir())).toBe(true);
    expect(info.home).toBe(info.cwd);
    // Temp directory must be removed after run completes.
    expect(existsSync(path.join(info.cwd, "scratch.txt"))).toBe(false);
    expect(existsSync(info.cwd)).toBe(false);
  });

  it("enforces bounded stdout/stderr truncation", async () => {
    const res = await runner.execute(
      makeRequest({
        max_output_bytes: 128,
        code: `
import sys
def noisy():
    print("X" * 1000)
    sys.stderr.write("Y" * 1000)
    return 7
`,
        entrypoint: "noisy",
        fixtures: [
          {
            id: "trunc-1",
            name: "truncation",
            args: [],
            kwargs: {},
            expected: 7,
            comparator_id: "exact_equal",
            comparator_config: {},
            requires_torch: false,
          },
        ],
      }),
    );
    expect(res.verdict).toBe("AC");
    expect(res.truncated).toBe(true);
    expect(res.stdout_truncated).toBe(true);
    expect(res.stderr_truncated).toBe(true);
    expect(Buffer.byteLength(res.stdout, "utf8")).toBeLessThanOrEqual(128);
    expect(Buffer.byteLength(res.stderr, "utf8")).toBeLessThanOrEqual(128);
  });

  it("caps concurrent subprocess executions", async () => {
    const limited = new PythonRunner({ maxConcurrent: 2 });
    limited.resetStats();

    const makeSlow = (id: string) =>
      limited.execute(
        makeRequest({
          code: "import time\ndef slow():\n    time.sleep(0.15)\n    return 1",
          entrypoint: "slow",
          fixtures: [
            {
              id,
              name: id,
              args: [],
              kwargs: {},
              expected: 1,
              comparator_id: "exact_equal",
              comparator_config: {},
              requires_torch: false,
            },
          ],
        }),
      );

    const results = await Promise.all([
      makeSlow("c1"),
      makeSlow("c2"),
      makeSlow("c3"),
      makeSlow("c4"),
      makeSlow("c5"),
    ]);

    expect(results.every((r) => r.verdict === "AC")).toBe(true);
    expect(limited.maxObservedConcurrency).toBeLessThanOrEqual(2);
    expect(limited.activeRuns).toBe(0);
    expect(limited.queuedRuns).toBe(0);
  });
});
