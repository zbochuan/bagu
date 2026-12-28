#!/usr/bin/env node
/**
 * Bounded Parallel Doc-Code Gate Runner (adapted from deepseek-ai/deepseek-harness `run-gates.ts`).
 *
 * Runs the identical documentation-and-code bidirectional gate graph locally and in CI,
 * buffering per-gate output, enforcing optional fail-fast abort, and printing timing summaries.
 *
 * @see doc/subsystems/ci-and-governance.md
 */

import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

export function buildDocGates({ diffRange = null } = {}) {
  const couplingArgs = ["scripts/verify-doc-code-coupling.mjs"];
  if (diffRange) couplingArgs.push("--diff", diffRange[0], diffRange[1]);

  return [
    {
      id: "file-lines",
      label: "500-line file ceiling",
      command: process.execPath,
      args: ["scripts/check-file-lines.mjs"],
    },
    {
      id: "translation-pairing",
      label: "EN/ZH bilingual pairing & section hashes",
      command: process.execPath,
      args: ["scripts/verify-translation-pairing.mjs"],
    },
    {
      id: "doc-links",
      label: "Bidirectional Doc<->Code links & @see bindings",
      command: process.execPath,
      args: ["scripts/verify-doc-links.mjs"],
    },
    {
      id: "doc-catalog",
      label: "API, UI, SQLite schema, script & ownership bijection",
      command: process.execPath,
      args: ["scripts/verify-doc-catalog.mjs"],
    },
    {
      id: "type-equiv",
      label: "Verbatim TypeScript contract equivalence",
      command: process.execPath,
      args: ["scripts/verify-type-equiv.mjs"],
    },
    {
      id: "doc-typecheck",
      label: "Markdown TypeScript snippet compilation",
      command: process.execPath,
      args: ["scripts/verify-doc-typecheck.mjs"],
    },
    {
      id: "doc-code-coupling",
      label: "Bidirectional subsystem hash & diff coupling",
      command: process.execPath,
      args: couplingArgs,
    },
  ];
}

function executeGate(gate, cwd, signal) {
  return new Promise((resolve) => {
    const started = performance.now();
    const chunks = [];
    const child = spawn(gate.command, gate.args, {
      cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      signal,
    });

    child.stdout.on("data", (buf) => chunks.push(buf.toString("utf8")));
    child.stderr.on("data", (buf) => chunks.push(buf.toString("utf8")));

    child.on("error", (err) => {
      const aborted = signal?.aborted === true;
      resolve({
        gate,
        status: aborted ? "skipped" : "failed",
        durationMs: performance.now() - started,
        output: chunks.join("") + (aborted ? "" : `\n${err.message}\n`),
      });
    });

    child.on("close", (code) => {
      const aborted = signal?.aborted === true;
      resolve({
        gate,
        status: aborted ? "skipped" : code === 0 ? "passed" : "failed",
        durationMs: performance.now() - started,
        output: chunks.join(""),
      });
    });
  });
}

export async function runGateGraph(gates, { cwd = process.cwd(), concurrency, failFast = false } = {}) {
  const workers = Math.max(
    1,
    Math.min(gates.length, concurrency ?? Math.min(6, os.availableParallelism())),
  );
  const queue = [...gates];
  const results = [];
  const abort = new AbortController();

  async function worker() {
    while (queue.length > 0) {
      if (failFast && abort.signal.aborted) {
        const skippedGate = queue.shift();
        if (skippedGate) {
          results.push({
            gate: skippedGate,
            status: "skipped",
            durationMs: 0,
            output: "Skipped after earlier gate failure (BAGU_GATE_FAIL_FAST=1).\n",
          });
        }
        continue;
      }
      const gate = queue.shift();
      if (!gate) break;
      const res = await executeGate(gate, cwd, failFast ? abort.signal : undefined);
      results.push(res);
      if (failFast && res.status === "failed" && !abort.signal.aborted) {
        abort.abort();
      }
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()));
  const order = new Map(gates.map((g, idx) => [g.id, idx]));
  results.sort((a, b) => (order.get(a.gate.id) ?? 0) - (order.get(b.gate.id) ?? 0));
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const diffIdx = args.indexOf("--diff");
  let diffRange = null;
  if (diffIdx !== -1) {
    const base = args[diffIdx + 1];
    const head = args[diffIdx + 2] ?? "HEAD";
    if (!base) {
      console.error("run-doc-gates: --diff requires <base> [<head>]");
      process.exit(1);
    }
    diffRange = [base, head];
  }

  const failFast = process.env.BAGU_GATE_FAIL_FAST === "1";
  const gates = buildDocGates({ diffRange });
  const totalStart = performance.now();
  console.log(
    `run-doc-gates: running ${gates.length} bidirectional doc-code gate(s)${failFast ? " (fail-fast)" : ""}...`,
  );

  const results = await runGateGraph(gates, { failFast });
  for (const res of results) {
    const badge = res.status === "passed" ? "PASS" : res.status === "skipped" ? "SKIP" : "FAIL";
    console.log(`\n[${badge}] ${res.gate.id} — ${res.gate.label} (${res.durationMs.toFixed(0)} ms)`);
    if (res.output.trim()) {
      for (const line of res.output.trimEnd().split("\n")) {
        console.log(`  ${line}`);
      }
    }
  }

  const failed = results.filter((r) => r.status === "failed" || r.status === "skipped");
  const elapsed = ((performance.now() - totalStart) / 1000).toFixed(2);
  if (failed.length > 0) {
    console.error(
      `\nrun-doc-gates: ${failed.length}/${results.length} gate(s) did not pass (${elapsed}s).`,
    );
    process.exit(1);
  }
  console.log(`\nrun-doc-gates: all ${results.length} gate(s) passed in ${elapsed}s.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
