#!/usr/bin/env node
/**
 * Markdown TypeScript Fence Compiler Gate (adapted from deepseek-ai/deepseek-harness `doc-typecheck`).
 *
 * Extracts every ` ```ts check ` block in `README*.md` and `doc/**\/*.md` and
 * compiles them with the repository's native TypeScript 7 (`tsc --noEmit`) compiler
 * against `tsconfig.json`. Maps any compiler error back to `<doc.md>:<line>`.
 *
 * @see doc/subsystems/ci-and-governance.md
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractFences, matchesAnyGlob, walkRepoFiles } from "./doc-sync-shared.mjs";

const DOC_GLOBS = ["README.md", "README.zh.md", "doc/**/*.md"];

function resolveTscBinary(rootDir) {
  const localBin = path.join(rootDir, "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  if (fs.existsSync(localBin)) return localBin;
  const fallbackBin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  if (fs.existsSync(fallbackBin)) return fallbackBin;
  return "tsc";
}

export function auditDocTypecheck(rootDir = process.cwd()) {
  const errors = [];
  const tsconfigAbs = path.join(rootDir, "tsconfig.json");
  if (!fs.existsSync(tsconfigAbs)) {
    return { checkedBlocks: 0, errors: ["tsconfig.json: missing TypeScript configuration"] };
  }

  const docs = walkRepoFiles(rootDir)
    .filter((f) => matchesAnyGlob(f, DOC_GLOBS))
    .sort();

  const blocks = [];
  const seenZhMirrors = new Set();

  for (const docRel of docs) {
    const text = fs.readFileSync(path.join(rootDir, docRel), "utf8");
    for (const fence of extractFences(text)) {
      if (fence.info !== "ts check") continue;
      if (!fence.closed) {
        errors.push(`${docRel}:${fence.line}: unterminated \`ts check\` fence`);
        continue;
      }
      if (!docRel.endsWith(".zh.md")) {
        seenZhMirrors.add(`${docRel}::${fence.code.trim()}`);
        blocks.push({ doc: docRel, line: fence.line, code: fence.code });
      } else {
        const enRel = `${docRel.slice(0, -".zh.md".length)}.md`;
        if (!seenZhMirrors.has(`${enRel}::${fence.code.trim()}`)) {
          blocks.push({ doc: docRel, line: fence.line, code: fence.code });
        }
      }
    }
  }

  if (blocks.length === 0) {
    errors.push("no `ts check` fences found across documentation corpus");
    return { checkedBlocks: 0, errors };
  }

  if (errors.length > 0) {
    return { checkedBlocks: blocks.length, errors };
  }

  const cacheParent = path.join(rootDir, ".next", "cache");
  fs.mkdirSync(cacheParent, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(cacheParent, "doc-typecheck-"));
  try {
    const blockByBase = new Map();
    const includeFiles = [];
    const nextEnv = path.join(rootDir, "next-env.d.ts");
    if (fs.existsSync(nextEnv)) includeFiles.push(nextEnv);

    for (let i = 0; i < blocks.length; i++) {
      const fileName = `block_${i}.ts`;
      const absFile = path.join(tmpDir, fileName);
      const body = blocks[i].code.endsWith("\n") ? blocks[i].code : `${blocks[i].code}\n`;
      fs.writeFileSync(absFile, `${body}export {};\n`, "utf8");
      blockByBase.set(fileName, blocks[i]);
      includeFiles.push(absFile);
    }

    const baseConfig = JSON.parse(fs.readFileSync(tsconfigAbs, "utf8"));
    const baseOpts = baseConfig.compilerOptions ?? {};
    const rewrittenPaths = {};
    for (const [alias, targets] of Object.entries(baseOpts.paths ?? {})) {
      rewrittenPaths[alias] = targets.map((t) => path.resolve(rootDir, t));
    }

    const tempTsconfig = path.join(tmpDir, "tsconfig.doc.json");
    fs.writeFileSync(
      tempTsconfig,
      JSON.stringify(
        {
          extends: tsconfigAbs,
          compilerOptions: {
            noEmit: true,
            incremental: false,
            types: ["node"],
            paths: rewrittenPaths,
          },
          files: includeFiles,
          include: [],
        },
        null,
        2,
      ),
      "utf8",
    );

    const tscBin = resolveTscBinary(rootDir);
    const proc = spawnSync(tscBin, ["--pretty", "false", "--noEmit", "-p", tempTsconfig], {
      cwd: rootDir,
      encoding: "utf8",
    });

    if (proc.status !== 0) {
      const combined = `${proc.stdout ?? ""}\n${proc.stderr ?? ""}`.trim();
      for (const rawLine of combined.split(/\r?\n/)) {
        if (!rawLine.trim()) continue;
        const m = rawLine.match(/^(.*?(block_\d+\.ts))\((\d+),(\d+)\):\s*error\s+(TS\d+):\s*(.+)$/);
        if (m) {
          const blk = blockByBase.get(m[2]);
          if (blk) {
            const mdLine = blk.line + Number(m[3]);
            errors.push(`${blk.doc}:${mdLine}:${m[4]} ${m[5]}: ${m[6]}`);
            continue;
          }
        }
        errors.push(rawLine.trim());
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return { checkedBlocks: blocks.length, errors };
}

function main() {
  const res = auditDocTypecheck(process.cwd());
  if (res.errors.length > 0) {
    console.error("verify-doc-typecheck: documentation TypeScript snippet errors found:");
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `verify-doc-typecheck: ${res.checkedBlocks} documentation \`ts check\` snippet(s) compiled cleanly against tsconfig.json.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
