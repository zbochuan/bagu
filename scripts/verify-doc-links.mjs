#!/usr/bin/env node
/**
 * Bidirectional Documentation & Source Reference Integrity Gate
 * (adapted from deepseek-ai/deepseek-harness `verify-md-links` + `verify-doc-refs`).
 *
 * Enforces both navigation directions:
 *   1. Doc -> Code / Doc:
 *      - Every relative Markdown link & `#anchor` in `README*.md`, `AGENTS.md`, and `doc/**\/*.md`
 *        resolves on disk; brittle `#L123` line-number links are rejected.
 *      - Every inline-code repo path (`src/...`, `runner/...`, `scripts/...`, `.github/...`)
 *        in `README*.md` and `doc/**\/*.md` exists on disk.
 *   2. Code -> Doc:
 *      - Every `doc/.../*.md(#anchor)` cited in `src/`, `scripts/`, or `runner/` resolves.
 *      - Every subsystem primary entrypoint in `scripts/doc-code-map.json` carries an explicit
 *        `@see doc/subsystems/<id>.md` back-reference linking source back to its owning doc.
 *
 * @see doc/subsystems/ci-and-governance.md
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  matchesAnyGlob,
  normalizeNewlines,
  scanMarkdownOutsideFences,
  walkRepoFiles,
} from "./doc-sync-shared.mjs";

const DOC_LINK_SOURCES = ["README.md", "README.zh.md", "AGENTS.md", "doc/**/*.md"];
const INLINE_PATH_DOC_SOURCES = ["README.md", "README.zh.md", "doc/**/*.md"];
const CODE_REF_SOURCES = ["src/**/*.ts", "src/**/*.tsx", "scripts/*.mjs", "runner/*.py"];

function isExternalUrl(url) {
  if (url.startsWith("//") || url.startsWith("/")) return true;
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url);
}

function splitTarget(rawUrl) {
  const hashIdx = rawUrl.indexOf("#");
  const withoutHash = hashIdx === -1 ? rawUrl : rawUrl.slice(0, hashIdx);
  const rawFrag = hashIdx === -1 ? null : rawUrl.slice(hashIdx + 1).replace(/\?.*$/, "");
  const cleanPath = withoutHash.replace(/\?.*$/, "");
  let decodedPath = cleanPath;
  let decodedFrag = rawFrag;
  try {
    decodedPath = decodeURIComponent(cleanPath);
  } catch {
    // keep raw malformed escape so existence check fails cleanly
  }
  if (rawFrag !== null) {
    try {
      decodedFrag = decodeURIComponent(rawFrag);
    } catch {
      // keep raw
    }
  }
  return { pathPart: decodedPath, fragment: decodedFrag };
}

export function auditDocLinks(rootDir = process.cwd()) {
  const errors = [];
  const repoFiles = walkRepoFiles(rootDir).sort();
  const anchorCache = new Map();

  const getAnchors = (absMd) => {
    if (!anchorCache.has(absMd)) {
      const text = fs.readFileSync(absMd, "utf8");
      anchorCache.set(absMd, scanMarkdownOutsideFences(text).anchors);
    }
    return anchorCache.get(absMd);
  };

  // 1. Doc -> Code / Doc links + inline code paths
  const mdSources = repoFiles.filter((f) => matchesAnyGlob(f, DOC_LINK_SOURCES));
  let checkedLinks = 0;

  for (const docRel of mdSources) {
    const docAbs = path.join(rootDir, docRel);
    const md = fs.readFileSync(docAbs, "utf8");
    const { proseLines } = scanMarkdownOutsideFences(md);
    const checkInlinePaths = matchesAnyGlob(docRel, INLINE_PATH_DOC_SOURCES);

    for (const { lineNo, text } of proseLines) {
      // Strip inline code spans before scanning `[label](url)` links so regexes inside backticks don't match
      const withoutInlineCode = text.replace(/`[^`]*`/g, "");
      for (const m of withoutInlineCode.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        const url = m[1].trim();
        if (!url || isExternalUrl(url)) continue;
        checkedLinks += 1;

        const { pathPart, fragment } = splitTarget(url);
        if (fragment && /^L\d+(?:-L?\d+)?$/i.test(fragment)) {
          errors.push(
            `${docRel}:${lineNo}: link "${url}" uses brittle line-number reference (#${fragment})`,
          );
          continue;
        }

        const targetAbs = pathPart
          ? path.resolve(path.dirname(docAbs), pathPart)
          : docAbs;

        if (!fs.existsSync(targetAbs)) {
          errors.push(`${docRel}:${lineNo}: broken relative link "${url}" (target does not exist)`);
          continue;
        }

        if (fragment && targetAbs.endsWith(".md") && fs.statSync(targetAbs).isFile()) {
          const anchors = getAnchors(targetAbs);
          if (!anchors.has(fragment)) {
            errors.push(
              `${docRel}:${lineNo}: broken anchor "#${fragment}" in link "${url}"`,
            );
          }
        }
      }

      if (checkInlinePaths) {
        for (const codeSpan of text.matchAll(/`([^`]+)`/g)) {
          const token = codeSpan[1].trim();
          if (
            !/^(?:src|runner|scripts|\.github|doc|content)\/[A-Za-z0-9._/[\]-]+$/.test(token)
          ) {
            continue;
          }
          // Skip intentional runtime/gitignored paths such as data/bagu.db or runner/.venv
          if (token.startsWith("runner/.venv") || token === "doc/code-doc-sync.yaml") {
            if (!fs.existsSync(path.join(rootDir, token)) && token.startsWith("runner/.venv")) {
              continue;
            }
          }
          if (!fs.existsSync(path.join(rootDir, token))) {
            errors.push(
              `${docRel}:${lineNo}: inline code path \`${token}\` does not exist in repository`,
            );
          }
        }
      }
    }
  }

  // 2. Code -> Doc references + required @see subsystem back-links
  const codeSources = repoFiles.filter((f) => matchesAnyGlob(f, CODE_REF_SOURCES));
  let checkedCodeRefs = 0;

  const DOC_REF_RE = /\bdoc\/[A-Za-z0-9._/-]+\.md(?:#[A-Za-z0-9_\p{L}\p{N}-]+)?/gu;
  for (const codeRel of codeSources) {
    const abs = path.join(rootDir, codeRel);
    const lines = normalizeNewlines(fs.readFileSync(abs, "utf8")).split("\n");
    for (let i = 0; i < lines.length; i++) {
      for (const m of lines[i].matchAll(DOC_REF_RE)) {
        const ref = m[0];
        // Ignore template placeholders in generator/verifier regex comments
        if (ref.includes("..")) continue;
        checkedCodeRefs += 1;
        const { pathPart, fragment } = splitTarget(ref);
        const targetAbs = path.join(rootDir, pathPart);
        if (!fs.existsSync(targetAbs)) {
          errors.push(
            `${codeRel}:${i + 1}: broken documentation reference "${ref}" (target does not exist)`,
          );
          continue;
        }
        if (fragment) {
          const anchors = getAnchors(targetAbs);
          if (!anchors.has(fragment)) {
            errors.push(
              `${codeRel}:${i + 1}: broken documentation anchor "#${fragment}" in "${ref}"`,
            );
          }
        }
      }
    }
  }

  // 3. Enforce explicit @see back-references on subsystem entrypoints
  const mapAbs = path.join(rootDir, "scripts/doc-code-map.json");
  let checkedEntrypoints = 0;
  if (fs.existsSync(mapAbs)) {
    const docMap = JSON.parse(fs.readFileSync(mapAbs, "utf8"));
    for (const sub of docMap.subsystems ?? []) {
      const primaryDoc = (sub.docs ?? [])[0];
      if (!primaryDoc) continue;
      for (const entryRel of sub.entrypoints ?? []) {
        const entryAbs = path.join(rootDir, entryRel);
        if (!fs.existsSync(entryAbs)) {
          errors.push(
            `scripts/doc-code-map.json [${sub.id}]: entrypoint "${entryRel}" does not exist`,
          );
          continue;
        }
        checkedEntrypoints += 1;
        const content = fs.readFileSync(entryAbs, "utf8");
        if (!content.includes(`@see ${primaryDoc}`)) {
          errors.push(
            `${entryRel}: missing required Code -> Doc ownership tag "@see ${primaryDoc}"`,
          );
        }
      }
    }
  }

  return {
    mdSources: mdSources.length,
    checkedLinks,
    checkedCodeRefs,
    checkedEntrypoints,
    errors,
  };
}

function main() {
  const res = auditDocLinks(process.cwd());
  if (res.errors.length > 0) {
    console.error("verify-doc-links: bidirectional link/reference violations found:");
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `verify-doc-links: ${res.checkedLinks} doc link(s), ${res.checkedCodeRefs} code->doc ref(s), and ${res.checkedEntrypoints} entrypoint @see binding(s) verified across ${res.mdSources} Markdown file(s).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
