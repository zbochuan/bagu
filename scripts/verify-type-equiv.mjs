#!/usr/bin/env node
/**
 * Verbatim Source-Contract Equivalence Gate (adapted from deepseek-ai/deepseek-harness).
 *
 * Verifies 1:1 AST and JSDoc equivalence between ` ```ts type-equiv ` blocks in
 * Markdown docs and their authoritative TypeScript declarations in `src/`.
 * Paired `.zh.md` files must preserve identical `ts type-equiv` blocks.
 *
 * @see doc/subsystems/ci-and-governance.md
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractFences, matchesAnyGlob, walkRepoFiles } from "./doc-sync-shared.mjs";
import { extractTopLevelDeclarations } from "./ts-source-scan.mjs";

const DOC_GLOBS = ["README.md", "README.zh.md", "doc/**/*.md"];
const MANIFEST_REL = "scripts/type-equiv.manifest.json";

function stripExport(code) {
  return code.replace(/^export\s+(default\s+)?/gm, "");
}

function normalizeStructure(code) {
  return stripExport(code)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeJSDoc(code) {
  return [...code.matchAll(/\/\*\*[\s\S]*?\*\//g)].map((m) =>
    m[0].replace(/\s+/g, " ").trim(),
  );
}

export function parseDeclaredSymbols(code) {
  return extractTopLevelDeclarations(code).map((d) => d.name);
}

function extractSourceSnippet(parsedCache, rootDir, sourceRel, symbols) {
  let cached = parsedCache.get(sourceRel);
  if (!cached) {
    const abs = path.join(rootDir, sourceRel);
    if (!fs.existsSync(abs)) return { error: `source file ${sourceRel} does not exist` };
    const text = fs.readFileSync(abs, "utf8");
    const decls = extractTopLevelDeclarations(text);
    cached = new Map(decls.map((d) => [d.name, d]));
    parsedCache.set(sourceRel, cached);
  }

  const parts = [];
  for (const sym of symbols) {
    const found = cached.get(sym);
    if (!found) {
      return { error: `symbol "${sym}" not found in ${sourceRel}` };
    }
    parts.push(found.jsDoc ? `${found.jsDoc}\n${found.declaration}` : found.declaration);
  }
  return { code: parts.join("\n\n") };
}

function extractDocBlocks(rootDir, docRel) {
  const source = fs.readFileSync(path.join(rootDir, docRel), "utf8");
  const blocks = [];
  const errors = [];

  for (const fence of extractFences(source)) {
    if (fence.info !== "ts type-equiv") continue;
    if (!fence.closed) {
      errors.push(`${docRel}:${fence.line}: unterminated \`ts type-equiv\` fence`);
      continue;
    }
    const symbols = parseDeclaredSymbols(fence.code, `${docRel}:${fence.line}.ts`);
    if (symbols.length === 0) {
      errors.push(
        `${docRel}:${fence.line}: \`ts type-equiv\` block has no parseable top-level declaration`,
      );
      continue;
    }
    blocks.push({
      doc: docRel,
      line: fence.line,
      symbols,
      symbolKey: symbols.join("+"),
      code: fence.code,
    });
  }
  return { blocks, errors };
}

export function auditTypeEquiv(rootDir = process.cwd()) {
  const errors = [];
  const manifestAbs = path.join(rootDir, MANIFEST_REL);
  if (!fs.existsSync(manifestAbs)) {
    return {
      verified: 0,
      derivatives: 0,
      errors: [`missing manifest ${MANIFEST_REL}`],
    };
  }

  const manifest = JSON.parse(fs.readFileSync(manifestAbs, "utf8"));
  const entries = Array.isArray(manifest.entries) ? manifest.entries : [];

  const allDocs = walkRepoFiles(rootDir)
    .filter((f) => matchesAnyGlob(f, DOC_GLOBS))
    .sort();

  const primaryDocs = allDocs.filter((f) => !f.endsWith(".zh.md"));
  const zhDocs = allDocs.filter((f) => f.endsWith(".zh.md"));

  const primaryBlocks = [];
  const blocksByDoc = new Map();

  for (const docRel of primaryDocs) {
    const res = extractDocBlocks(rootDir, docRel);
    errors.push(...res.errors);
    primaryBlocks.push(...res.blocks);
    blocksByDoc.set(docRel, res.blocks);
  }

  let derivatives = 0;
  for (const zhRel of zhDocs) {
    const res = extractDocBlocks(rootDir, zhRel);
    errors.push(...res.errors);
    const enRel = `${zhRel.slice(0, -".zh.md".length)}.md`;
    const enBlocks = blocksByDoc.get(enRel) ?? [];
    if (res.blocks.length !== enBlocks.length) {
      errors.push(
        `${zhRel}: has ${res.blocks.length} \`ts type-equiv\` block(s), but paired ${enRel} has ${enBlocks.length}`,
      );
      continue;
    }
    for (let i = 0; i < res.blocks.length; i++) {
      const zhBlock = res.blocks[i];
      const enBlock = enBlocks[i];
      if (
        normalizeStructure(zhBlock.code) !== normalizeStructure(enBlock.code) ||
        JSON.stringify(normalizeJSDoc(zhBlock.code)) !== JSON.stringify(normalizeJSDoc(enBlock.code))
      ) {
        errors.push(
          `${zhRel}:${zhBlock.line}: \`ts type-equiv\` block (${zhBlock.symbolKey}) drifted from paired ${enRel}:${enBlock.line}`,
        );
      } else {
        derivatives += 1;
      }
    }
  }

  if (entries.length === 0) {
    errors.push(`${MANIFEST_REL}: empty type-equiv manifest corpus`);
  }

  const keyOf = (doc, symbols) => `${doc}::${symbols.join("+")}`;
  const blockByKey = new Map();
  for (const b of primaryBlocks) {
    const key = keyOf(b.doc, b.symbols);
    if (blockByKey.has(key)) {
      errors.push(`duplicate \`ts type-equiv\` block for ${b.symbolKey} in ${b.doc}:${b.line}`);
      continue;
    }
    blockByKey.set(key, b);
  }

  const entryByKey = new Map();
  for (const e of entries) {
    const symbols = Array.isArray(e.symbols) ? e.symbols : [e.symbol];
    if (!e.doc || !e.source || symbols.some((s) => typeof s !== "string" || !s)) {
      errors.push(`${MANIFEST_REL}: invalid entry ${JSON.stringify(e)}`);
      continue;
    }
    if (!fs.existsSync(path.join(rootDir, e.doc))) {
      errors.push(`${MANIFEST_REL}: references missing doc ${e.doc}`);
    }
    const key = keyOf(e.doc, symbols);
    if (entryByKey.has(key)) {
      errors.push(`${MANIFEST_REL}: duplicate entry for ${symbols.join("+")} in ${e.doc}`);
      continue;
    }
    entryByKey.set(key, { ...e, symbols });
  }

  for (const [key, b] of blockByKey.entries()) {
    if (!entryByKey.has(key)) {
      errors.push(
        `${b.doc}:${b.line}: \`ts type-equiv\` block (${b.symbolKey}) has no manifest entry in ${MANIFEST_REL}`,
      );
    }
  }
  for (const [key, e] of entryByKey.entries()) {
    if (!blockByKey.has(key)) {
      errors.push(
        `${MANIFEST_REL}: entry for ${e.symbols.join("+")} in ${e.doc} has no matching \`ts type-equiv\` block`,
      );
    }
  }

  const parsedCache = new Map();
  let verified = 0;
  for (const [key, e] of entryByKey.entries()) {
    const block = blockByKey.get(key);
    if (!block) continue;
    const extracted = extractSourceSnippet(parsedCache, rootDir, e.source, e.symbols);
    if (extracted.error) {
      errors.push(`${e.doc}:${block.line}: ${extracted.error}`);
      continue;
    }
    const srcStruct = normalizeStructure(extracted.code);
    const docStruct = normalizeStructure(block.code);
    const srcDocs = normalizeJSDoc(extracted.code);
    const docDocs = normalizeJSDoc(block.code);

    if (srcStruct !== docStruct || JSON.stringify(srcDocs) !== JSON.stringify(docDocs)) {
      errors.push(
        `DRIFT ${e.doc}:${block.line} (${e.symbols.join(", ")}) vs ${e.source}\n` +
          `    source: ${srcStruct}\n` +
          `    doc:    ${docStruct}`,
      );
      continue;
    }
    verified += 1;
  }

  return { verified, derivatives, errors };
}

function main() {
  const result = auditTypeEquiv(process.cwd());
  if (result.errors.length > 0) {
    console.error("verify-type-equiv: contract equivalence violations found:");
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `verify-type-equiv: ${result.verified} primary contract block(s) and ${result.derivatives} Chinese derivative(s) match TypeScript source 1:1.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
