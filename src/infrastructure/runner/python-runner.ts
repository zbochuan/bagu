// @see doc/subsystems/runner-and-privacy.md
import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { access, mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";

import {
  RunnerRequestSchema,
  RunnerResultSchema,
  type RunnerPhase,
  type RunnerRequest,
  type RunnerResult,
} from "@/core/contracts/runner";
import type { RunnerPort } from "@/core/ports";

import { BoundedByteCollector, ConcurrencySemaphore, killProcessGroup } from "./process-control";

const DEFAULT_MAX_CONCURRENT = 2;
const DEFAULT_STARTUP_GRACE_MS = 5_000;
const DEFAULT_MAX_EXTERNAL_TIMEOUT_MS = 60_000;
const MAX_ERROR_CHARS = 4_096;

const SECRET_ENV_PATTERN =
  /(api_?key|token|secret|password|passwd|credential|private_?key|openai|anthropic|gemini|google_api|aws_|azure_|hf_|github_|gitlab_|slack_|stripe_|database_url)/i;

const SAFE_PASSTHROUGH_ENV_KEYS = ["PATH"] as const;

export interface PythonRunnerOptions {
  /** Absolute path to the fixed Python 3.12 interpreter (defaults to runner/.venv/bin/python). */
  pythonPath?: string;
  /** Absolute path to runner/execute.py (defaults to <cwd>/runner/execute.py). */
  harnessPath?: string;
  /** Maximum number of concurrent runner subprocesses (default: 2). */
  maxConcurrent?: number;
  /** Extra wall-clock grace above request.timeout_ms for Python startup + imports (default: 5000ms). */
  startupGraceMs?: number;
  /** Hard upper bound on external wall-clock timeout (default: 60000ms). */
  maxExternalTimeoutMs?: number;
  /** Optional explicit env allowlist additions (secret patterns are always stripped). */
  extraEnvAllowlist?: string[];
  /** Optional source env object (defaults to process.env). */
  sourceEnv?: Record<string, string | undefined>;
}

function truncateText(text: string, maxChars = MAX_ERROR_CHARS): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}...[truncated]`;
}

function syntheticErrorResult(params: {
  verdict: "RUNNER_ERROR" | "TLE";
  phase: RunnerPhase;
  error: string;
  startupMs?: number;
  executionMs?: number;
  stdout?: string;
  stderr?: string;
  truncated?: boolean;
}): RunnerResult {
  return {
    verdict: params.verdict,
    phase: params.phase,
    error: truncateText(params.error),
    startup_ms: Math.max(0, Number((params.startupMs ?? 0).toFixed(3))),
    import_ms: 0,
    execution_ms: Math.max(0, Number((params.executionMs ?? 0).toFixed(3))),
    validation_ms: 0,
    stdout: params.stdout ?? "",
    stderr: params.stderr ?? "",
    truncated: Boolean(params.truncated),
    stdout_truncated: false,
    stderr_truncated: Boolean(params.truncated),
    cases: [],
  };
}

export function buildSanitizedRunnerEnv(
  tempDir: string,
  seed: number,
  sourceEnv: Record<string, string | undefined> = process.env,
  extraAllowlist: string[] = [],
): Record<string, string> {
  const env: Record<string, string> = {
    HOME: tempDir,
    TMPDIR: tempDir,
    TMP: tempDir,
    TEMP: tempDir,
    LANG: "C.UTF-8",
    LC_ALL: "C.UTF-8",
    PYTHONNOUSERSITE: "1",
    PYTHONDONTWRITEBYTECODE: "1",
    PYTHONUNBUFFERED: "1",
    PYTHONHASHSEED: String(Math.abs(seed) >>> 0),
    OPENBLAS_NUM_THREADS: "1",
    OMP_NUM_THREADS: "1",
    MKL_NUM_THREADS: "1",
    NUMEXPR_NUM_THREADS: "1",
  };

  for (const key of SAFE_PASSTHROUGH_ENV_KEYS) {
    const val = sourceEnv[key];
    if (typeof val === "string" && val.length > 0) {
      env[key] = val;
    }
  }
  if (!env.PATH) {
    env.PATH = "/usr/local/bin:/usr/bin:/bin";
  }

  for (const key of extraAllowlist) {
    if (SECRET_ENV_PATTERN.test(key)) continue;
    const val = sourceEnv[key];
    if (typeof val === "string") {
      env[key] = val;
    }
  }

  // Final defense-in-depth sweep against secret-like keys.
  for (const key of Object.keys(env)) {
    if (SECRET_ENV_PATTERN.test(key)) {
      delete env[key];
    }
  }

  return env;
}

export class PythonRunner implements RunnerPort {
  private readonly pythonPath: string;
  private readonly harnessPath: string;
  private readonly startupGraceMs: number;
  private readonly maxExternalTimeoutMs: number;
  private readonly extraEnvAllowlist: string[];
  private readonly sourceEnv: Record<string, string | undefined> | undefined;
  private readonly semaphore: ConcurrencySemaphore;
  private peakConcurrent = 0;

  constructor(options: PythonRunnerOptions = {}) {
    const rootDir = process.cwd();
    this.pythonPath =
      options.pythonPath ?? path.resolve(rootDir, "runner/.venv/bin/python");
    this.harnessPath =
      options.harnessPath ?? path.resolve(rootDir, "runner/execute.py");
    const maxConcurrent = Math.max(1, options.maxConcurrent ?? DEFAULT_MAX_CONCURRENT);
    this.startupGraceMs = Math.max(100, options.startupGraceMs ?? DEFAULT_STARTUP_GRACE_MS);
    this.maxExternalTimeoutMs = Math.max(
      500,
      options.maxExternalTimeoutMs ?? DEFAULT_MAX_EXTERNAL_TIMEOUT_MS,
    );
    this.extraEnvAllowlist = options.extraEnvAllowlist ?? [];
    this.sourceEnv = options.sourceEnv;
    this.semaphore = new ConcurrencySemaphore(maxConcurrent);
  }

  get activeRuns(): number {
    return this.semaphore.activeCount;
  }

  get queuedRuns(): number {
    return this.semaphore.queuedCount;
  }

  get maxObservedConcurrency(): number {
    return this.peakConcurrent;
  }

  resetStats(): void {
    this.peakConcurrent = this.semaphore.activeCount;
  }

  async execute(request: RunnerRequest, signal?: AbortSignal): Promise<RunnerResult> {
    const parsedReq = RunnerRequestSchema.safeParse(request);
    if (!parsedReq.success) {
      return syntheticErrorResult({
        verdict: "RUNNER_ERROR",
        phase: "startup",
        error: `Invalid runner request: ${parsedReq.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}`,
      });
    }
    const validRequest = parsedReq.data;

    const acquired = await this.semaphore.acquire(signal);
    if (!acquired) {
      return syntheticErrorResult({
        verdict: "RUNNER_ERROR",
        phase: "startup",
        error: "Execution cancelled before starting subprocess",
      });
    }

    if (this.semaphore.activeCount > this.peakConcurrent) {
      this.peakConcurrent = this.semaphore.activeCount;
    }

    let tempDir: string | null = null;
    try {
      try {
        await access(this.pythonPath, fsConstants.X_OK);
      } catch {
        return syntheticErrorResult({
          verdict: "RUNNER_ERROR",
          phase: "startup",
          error: `Python interpreter not found or not executable at ${this.pythonPath}`,
        });
      }

      try {
        await access(this.harnessPath, fsConstants.R_OK);
      } catch {
        return syntheticErrorResult({
          verdict: "RUNNER_ERROR",
          phase: "startup",
          error: `Runner harness script not found at ${this.harnessPath}`,
        });
      }

      const rawTempDir = await mkdtemp(path.join(os.tmpdir(), "bagu-runner-"));
      tempDir = await realpath(rawTempDir).catch(() => rawTempDir);
      const env = buildSanitizedRunnerEnv(
        tempDir,
        validRequest.seed,
        this.sourceEnv ?? process.env,
        this.extraEnvAllowlist,
      );

      return await this.runSubprocess(validRequest, tempDir, env, signal);
    } catch (err) {
      return syntheticErrorResult({
        verdict: "RUNNER_ERROR",
        phase: "startup",
        error: `Runner supervisor failure: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      if (tempDir) {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
      this.semaphore.release();
    }
  }

  private runSubprocess(
    request: RunnerRequest,
    tempDir: string,
    env: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<RunnerResult> {
    const wallStart = performance.now();
    const externalTimeoutMs = Math.min(
      this.maxExternalTimeoutMs,
      request.timeout_ms + this.startupGraceMs,
    );
    const maxProtocolBytes = Math.max(request.max_output_bytes * 4 + 262_144, 1_048_576);
    const maxStderrBytes = Math.max(request.max_output_bytes, 65_536);

    return new Promise<RunnerResult>((resolve) => {
      let finished = false;
      let timedOut = false;
      let aborted = false;
      let protocolOverflow = false;

      const stdoutCollector = new BoundedByteCollector(maxProtocolBytes);
      const stderrCollector = new BoundedByteCollector(maxStderrBytes);

      const child = spawn(this.pythonPath, [this.harnessPath], {
        shell: false,
        cwd: tempDir,
        env: env as NodeJS.ProcessEnv,
        detached: process.platform !== "win32",
        stdio: ["pipe", "pipe", "pipe"],
      });

      const pid = child.pid;
      let timeoutHandle: NodeJS.Timeout | undefined;

      const cleanupListeners = () => {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
          timeoutHandle = undefined;
        }
        if (signal) {
          signal.removeEventListener("abort", onAbort);
        }
      };

      const finalize = (result: RunnerResult) => {
        if (finished) return;
        finished = true;
        cleanupListeners();
        resolve(result);
      };

      const onAbort = () => {
        if (finished) return;
        aborted = true;
        killProcessGroup(pid, "SIGKILL");
      };

      if (signal) {
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener("abort", onAbort, { once: true });
        }
      }

      timeoutHandle = setTimeout(() => {
        if (finished) return;
        timedOut = true;
        killProcessGroup(pid, "SIGKILL");
      }, externalTimeoutMs);

      child.stdout.on("data", (chunk: Buffer) => {
        stdoutCollector.push(chunk);
        if (stdoutCollector.truncated && !protocolOverflow) {
          protocolOverflow = true;
          killProcessGroup(pid, "SIGKILL");
        }
      });

      child.stderr.on("data", (chunk: Buffer) => {
        stderrCollector.push(chunk);
      });

      child.stdin.on("error", () => {
        // Ignore EPIPE when child exits before reading stdin.
      });

      child.on("error", (err) => {
        killProcessGroup(pid, "SIGKILL");
        finalize(
          syntheticErrorResult({
            verdict: "RUNNER_ERROR",
            phase: "startup",
            error: `Failed to spawn Python runner: ${err.message}`,
            startupMs: performance.now() - wallStart,
          }),
        );
      });

      child.on("exit", () => {
        // Ensure any detached grandchildren spawned inside the runner process group are cleaned up.
        killProcessGroup(pid, "SIGKILL");
      });

      child.on("close", (code, closeSignal) => {
        const elapsedMs = performance.now() - wallStart;
        const stderrText = stderrCollector.toString().trim();

        if (aborted) {
          finalize(
            syntheticErrorResult({
              verdict: "RUNNER_ERROR",
              phase: "execution",
              error: "Execution cancelled by caller",
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: stderrCollector.truncated,
            }),
          );
          return;
        }

        if (timedOut) {
          finalize(
            syntheticErrorResult({
              verdict: "TLE",
              phase: "execution",
              error: `Execution exceeded wall-clock limit (${externalTimeoutMs} ms) and process group was terminated`,
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: stderrCollector.truncated,
            }),
          );
          return;
        }

        if (protocolOverflow) {
          finalize(
            syntheticErrorResult({
              verdict: "RUNNER_ERROR",
              phase: "execution",
              error: `Runner stdout protocol exceeded limit (${maxProtocolBytes} bytes)`,
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: true,
            }),
          );
          return;
        }

        if (code !== 0) {
          const reason = closeSignal
            ? `signal ${closeSignal}`
            : `exit code ${code ?? "unknown"}`;
          const detail = stderrText ? `: ${stderrText}` : "";
          finalize(
            syntheticErrorResult({
              verdict: "RUNNER_ERROR",
              phase: "execution",
              error: `Runner subprocess failed (${reason})${detail}`,
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: stderrCollector.truncated,
            }),
          );
          return;
        }

        const rawStdout = stdoutCollector.toString().trim();
        if (!rawStdout) {
          finalize(
            syntheticErrorResult({
              verdict: "RUNNER_ERROR",
              phase: "validation",
              error: "Runner protocol error: empty stdout response",
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: stderrCollector.truncated,
            }),
          );
          return;
        }

        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawStdout);
        } catch (err) {
          finalize(
            syntheticErrorResult({
              verdict: "RUNNER_ERROR",
              phase: "validation",
              error: `Runner protocol error: invalid JSON (${err instanceof Error ? err.message : String(err)})`,
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: stderrCollector.truncated,
            }),
          );
          return;
        }

        const validated = RunnerResultSchema.safeParse(parsedJson);
        if (!validated.success) {
          finalize(
            syntheticErrorResult({
              verdict: "RUNNER_ERROR",
              phase: "validation",
              error: `Runner protocol schema mismatch: ${validated.error.issues
                .map((i) => `${i.path.join(".")}: ${i.message}`)
                .join("; ")}`,
              executionMs: elapsedMs,
              stderr: truncateText(stderrText),
              truncated: stderrCollector.truncated,
            }),
          );
          return;
        }

        finalize(validated.data);
      });

      try {
        child.stdin.write(JSON.stringify(request));
        child.stdin.end();
      } catch (err) {
        killProcessGroup(pid, "SIGKILL");
        finalize(
          syntheticErrorResult({
            verdict: "RUNNER_ERROR",
            phase: "startup",
            error: `Failed to write request to runner stdin: ${err instanceof Error ? err.message : String(err)}`,
            startupMs: performance.now() - wallStart,
          }),
        );
      }
    });
  }
}

export function createDefaultPythonRunner(options?: PythonRunnerOptions): PythonRunner {
  return new PythonRunner(options);
}
