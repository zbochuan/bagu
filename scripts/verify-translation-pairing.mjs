#!/usr/bin/env node
/**
 * Bilingual Documentation Pairing Verifier (inspired by deepseek-ai/deepseek-harness).
 *
 * Enforces the sibling triplet contract for all scoped documentation:
 *   - <name>.md          (English, equal authority)
 *   - <name>.zh.md       (Simplified Chinese, equal authority)
 *   - <name>.i18n.yaml   (Per-section SHA-256 consistency record)
 *
 * Usage:
 *   node scripts/verify-translation-pairing.mjs                 # Verify all scoped pairs
 *   node scripts/verify-translation-pairing.mjs <path...>       # Verify specific pair(s)
 *   node scripts/verify-translation-pairing.mjs --write         # Verify structure & write all .i18n.yaml
 *   node scripts/verify-translation-pairing.mjs --write <path>  # Verify structure & write matching pair(s)
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();
const SCOPED_DIRS = ["doc"];
const SCOPED_ROOT_FILES = ["README.md", "README.zh.md", "README.i18n.yaml"];
const EXEMPT_FILES = new Set(["doc/i18n/terminology.md"]);

function toPosix(relPath) {
  return relPath.split(path.sep).join("/");
}

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function normalizeSectionForHash(lines) {
  return lines
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
}

/**
 * Derive the canonical base path (POSIX, without .md / .zh.md / .i18n.yaml)
 * for any file belonging to a bilingual triplet.
 */
function getPairBase(relPosix) {
  if (EXEMPT_FILES.has(relPosix)) return null;
  if (relPosix.endsWith(".zh.md")) return relPosix.slice(0, -".zh.md".length);
  if (relPosix.endsWith(".i18n.yaml")) return relPosix.slice(0, -".i18n.yaml".length);
  if (relPosix.endsWith(".md")) return relPosix.slice(0, -".md".length);
  return null;
}

function walkDir(absDir, out = []) {
  if (!fs.existsSync(absDir)) return out;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(absDir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full, out);
    } else {
      out.push(toPosix(path.relative(REPO_ROOT, full)));
    }
  }
  return out;
}

function discoverPairBases(filterArgs) {
  const bases = new Set();

  for (const dir of SCOPED_DIRS) {
    const abs = path.join(REPO_ROOT, dir);
    for (const rel of walkDir(abs)) {
      const base = getPairBase(rel);
      if (base) bases.add(base);
    }
  }

  for (const rootFile of SCOPED_ROOT_FILES) {
    if (fs.existsSync(path.join(REPO_ROOT, rootFile))) {
      const base = getPairBase(rootFile);
      if (base) bases.add(base);
    }
  }

  let list = Array.from(bases).sort();

  if (filterArgs.length > 0) {
    const requestedBases = new Set(
      filterArgs.map((arg) => {
        const rel = toPosix(path.relative(REPO_ROOT, path.resolve(REPO_ROOT, arg)));
        return getPairBase(rel) ?? rel.replace(/\/$/, "");
      })
    );
    list = list.filter((base) =>
      Array.from(requestedBases).some((req) => base === req || base.startsWith(`${req}/`))
    );
  }

  return list;
}

function isTableSeparatorLine(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function countTableCols(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").length;
}

/**
 * Parse a Markdown file into structured sections (fence-aware).
 */
function parseMarkdown(content) {
  const normalized = normalizeNewlines(content);
  const lines = normalized.split("\n");

  const sections = [];
  let current = null;
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === "") {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      if (current) current.lines.push(line);
      continue;
    }

    if (!inFence) {
      const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (headingMatch) {
        current = {
          index: sections.length,
          level: headingMatch[1].length,
          heading: headingMatch[2].trim(),
          lineNo: i + 1,
          lines: [line],
        };
        sections.push(current);
        continue;
      }
    }

    if (current) {
      current.lines.push(line);
    } else if (line.trim() !== "") {
      // Content before the first heading is treated as preamble section (level 0)
      current = {
        index: sections.length,
        level: 0,
        heading: "(preamble)",
        lineNo: i + 1,
        lines: [line],
      };
      sections.push(current);
    }
  }

  for (const sec of sections) {
    sec.metrics = analyzeSectionMetrics(sec.lines);
    sec.sha256 = sha256(normalizeSectionForHash(sec.lines));
  }

  return {
    sha256: sha256(normalizeSectionForHash(lines)),
    sections,
    lines,
  };
}

function analyzeSectionMetrics(lines) {
  const codeBlocks = [];
  const tables = [];
  let bulletListItems = 0;
  let orderedListItems = 0;

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        const lang = fenceMatch[2].trim().split(/\s+/)[0]?.toLowerCase() ?? "";
        codeBlocks.push({ lang });
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === "") {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }

    if (inFence) continue;

    // Detect pipe table starting at header line i with separator at i + 1
    if (i + 1 < lines.length && lines[i].includes("|") && isTableSeparatorLine(lines[i + 1])) {
      const cols = countTableCols(lines[i]);
      let rows = 0;
      let j = i + 2;
      while (j < lines.length && lines[j].trim() !== "" && lines[j].includes("|")) {
        rows++;
        j++;
      }
      tables.push({ cols, rows });
      i = j - 1;
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      bulletListItems++;
    } else if (/^\s*\d+\.\s+/.test(line)) {
      orderedListItems++;
    }
  }

  return {
    codeBlocks,
    tables,
    bulletListItems,
    orderedListItems,
  };
}

function verifyLanguageSwitcher(parsed, expectedSwitcher, fileRel, errors) {
  const h1Index = parsed.lines.findIndex((l) => /^#\s+/.test(l));
  if (h1Index === -1) {
    errors.push(`${fileRel}: missing top-level H1 heading (# ...)`);
    return;
  }

  let nextIdx = h1Index + 1;
  while (nextIdx < parsed.lines.length && parsed.lines[nextIdx].trim() === "") {
    nextIdx++;
  }

  const actual = (parsed.lines[nextIdx] ?? "").trim();
  if (actual !== expectedSwitcher) {
    errors.push(
      `${fileRel}: expected language switcher right after H1 to be "${expectedSwitcher}", got "${actual}"`
    );
  }
}

function yamlEscape(str) {
  return JSON.stringify(str);
}

function serializeI18nYaml(base, enRel, zhRel, enParsed, zhParsed) {
  const out = [
    "# Auto-generated by scripts/verify-translation-pairing.mjs --write",
    "# Do not edit manually. Update both English and Chinese files, then run:",
    `#   pnpm run verify-translation-pairing --write ${enRel}`,
    "version: 1",
    "pair:",
    `  en: ${yamlEscape(enRel)}`,
    `  zh: ${yamlEscape(zhRel)}`,
    "document:",
    `  en_sha256: ${yamlEscape(enParsed.sha256)}`,
    `  zh_sha256: ${yamlEscape(zhParsed.sha256)}`,
    "sections:",
  ];

  for (let i = 0; i < enParsed.sections.length; i++) {
    const enSec = enParsed.sections[i];
    const zhSec = zhParsed.sections[i];
    out.push(`  - index: ${i}`);
    out.push(`    level: ${enSec.level}`);
    out.push(`    en_heading: ${yamlEscape(enSec.heading)}`);
    out.push(`    zh_heading: ${yamlEscape(zhSec.heading)}`);
    out.push(`    en_sha256: ${yamlEscape(enSec.sha256)}`);
    out.push(`    zh_sha256: ${yamlEscape(zhSec.sha256)}`);
  }

  return `${out.join("\n")}\n`;
}

/**
 * Minimal deterministic parser for our strict .i18n.yaml schema.
 */
function parseI18nYaml(text) {
  const lines = normalizeNewlines(text).split("\n");
  const record = {
    version: null,
    pair: {},
    document: {},
    sections: [],
  };

  let block = null;
  let currentSec = null;

  const parseVal = (raw) => {
    const v = raw.trim();
    if (v.startsWith('"') && v.endsWith('"')) return JSON.parse(v);
    if (/^\d+$/.test(v)) return Number(v);
    return v;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (rawLine.startsWith("version:")) {
      record.version = parseVal(rawLine.slice("version:".length));
      block = null;
    } else if (rawLine === "pair:") {
      block = "pair";
    } else if (rawLine === "document:") {
      block = "document";
    } else if (rawLine === "sections:") {
      block = "sections";
    } else if (block === "pair" || block === "document") {
      const m = rawLine.match(/^\s{2}([a-z0-9_]+):\s*(.+)$/);
      if (m) record[block][m[1]] = parseVal(m[2]);
    } else if (block === "sections") {
      const itemStart = rawLine.match(/^\s{2}-\s+([a-z0-9_]+):\s*(.+)$/);
      if (itemStart) {
        currentSec = { [itemStart[1]]: parseVal(itemStart[2]) };
        record.sections.push(currentSec);
      } else if (currentSec) {
        const m = rawLine.match(/^\s{4}([a-z0-9_]+):\s*(.+)$/);
        if (m) currentSec[m[1]] = parseVal(m[2]);
      }
    }
  }

  return record;
}

function verifyPair(base, { writeMode }) {
  const enRel = `${base}.md`;
  const zhRel = `${base}.zh.md`;
  const yamlRel = `${base}.i18n.yaml`;

  const enAbs = path.join(REPO_ROOT, enRel);
  const zhAbs = path.join(REPO_ROOT, zhRel);
  const yamlAbs = path.join(REPO_ROOT, yamlRel);

  const errors = [];

  if (!fs.existsSync(enAbs)) errors.push(`${base}: missing English counterpart (${enRel})`);
  if (!fs.existsSync(zhAbs)) errors.push(`${base}: missing Chinese counterpart (${zhRel})`);
  if (!writeMode && !fs.existsSync(yamlAbs)) {
    errors.push(`${base}: missing consistency record (${yamlRel}); run with --write after aligning both sides`);
  }

  if (!fs.existsSync(enAbs) || !fs.existsSync(zhAbs)) {
    return { base, errors, written: false };
  }

  const enContent = fs.readFileSync(enAbs, "utf8");
  const zhContent = fs.readFileSync(zhAbs, "utf8");
  const enParsed = parseMarkdown(enContent);
  const zhParsed = parseMarkdown(zhContent);

  const fileName = path.posix.basename(base);
  verifyLanguageSwitcher(enParsed, `English | [中文](${fileName}.zh.md)`, enRel, errors);
  verifyLanguageSwitcher(zhParsed, `[English](${fileName}.md) | 中文`, zhRel, errors);

  // Structural 1:1 parity checks
  if (enParsed.sections.length !== zhParsed.sections.length) {
    errors.push(
      `${base}: heading/section count mismatch (EN=${enParsed.sections.length}, ZH=${zhParsed.sections.length})`
    );
  } else {
    for (let i = 0; i < enParsed.sections.length; i++) {
      const enSec = enParsed.sections[i];
      const zhSec = zhParsed.sections[i];
      const label = `${base} section #${i} ("${enSec.heading}" / "${zhSec.heading}")`;

      if (enSec.level !== zhSec.level) {
        errors.push(`${label}: heading level mismatch (EN=H${enSec.level}, ZH=H${zhSec.level})`);
      }

      const enCode = enSec.metrics.codeBlocks;
      const zhCode = zhSec.metrics.codeBlocks;
      if (enCode.length !== zhCode.length) {
        errors.push(`${label}: code block count mismatch (EN=${enCode.length}, ZH=${zhCode.length})`);
      } else {
        for (let j = 0; j < enCode.length; j++) {
          if (enCode[j].lang !== zhCode[j].lang) {
            errors.push(
              `${label}: code block #${j + 1} language mismatch (EN="${enCode[j].lang}", ZH="${zhCode[j].lang}")`
            );
          }
        }
      }

      const enTables = enSec.metrics.tables;
      const zhTables = zhSec.metrics.tables;
      if (enTables.length !== zhTables.length) {
        errors.push(`${label}: table count mismatch (EN=${enTables.length}, ZH=${zhTables.length})`);
      } else {
        for (let j = 0; j < enTables.length; j++) {
          if (enTables[j].cols !== zhTables[j].cols || enTables[j].rows !== zhTables[j].rows) {
            errors.push(
              `${label}: table #${j + 1} shape mismatch (EN=${enTables[j].cols}x${enTables[j].rows}, ZH=${zhTables[j].cols}x${zhTables[j].rows})`
            );
          }
        }
      }

      if (enSec.metrics.bulletListItems !== zhSec.metrics.bulletListItems) {
        errors.push(
          `${label}: bullet list item count mismatch (EN=${enSec.metrics.bulletListItems}, ZH=${zhSec.metrics.bulletListItems})`
        );
      }

      if (enSec.metrics.orderedListItems !== zhSec.metrics.orderedListItems) {
        errors.push(
          `${label}: ordered list item count mismatch (EN=${enSec.metrics.orderedListItems}, ZH=${zhSec.metrics.orderedListItems})`
        );
      }
    }
  }

  if (writeMode) {
    if (errors.length > 0) {
      return { base, errors, written: false };
    }
    const yamlOut = serializeI18nYaml(base, enRel, zhRel, enParsed, zhParsed);
    fs.writeFileSync(yamlAbs, yamlOut, "utf8");
    return { base, errors: [], written: true };
  }

  // Hash verification against recorded .i18n.yaml
  if (fs.existsSync(yamlAbs)) {
    const recorded = parseI18nYaml(fs.readFileSync(yamlAbs, "utf8"));
    if (recorded.version !== 1) {
      errors.push(`${yamlRel}: unsupported version "${recorded.version}" (expected 1)`);
    }
    if (recorded.pair.en !== enRel || recorded.pair.zh !== zhRel) {
      errors.push(`${yamlRel}: pair paths do not match (${enRel}, ${zhRel})`);
    }
    if (recorded.sections.length !== enParsed.sections.length) {
      errors.push(
        `${yamlRel}: recorded section count (${recorded.sections.length}) does not match current documents (${enParsed.sections.length})`
      );
    } else {
      for (let i = 0; i < enParsed.sections.length; i++) {
        const rec = recorded.sections[i];
        const enSec = enParsed.sections[i];
        const zhSec = zhParsed.sections[i];

        const enDrifted = rec.en_sha256 !== enSec.sha256;
        const zhDrifted = rec.zh_sha256 !== zhSec.sha256;

        if (enDrifted && !zhDrifted) {
          errors.push(
            `${base} section #${i} ("${enSec.heading}"): EN changed without syncing ZH & updating ${yamlRel}`
          );
        } else if (!enDrifted && zhDrifted) {
          errors.push(
            `${base} section #${i} ("${zhSec.heading}"): ZH changed without syncing EN & updating ${yamlRel}`
          );
        } else if (enDrifted && zhDrifted) {
          errors.push(
            `${base} section #${i} ("${enSec.heading}"): both EN and ZH changed since last stamp; verify semantic parity and run --write ${enRel}`
          );
        }
      }
    }

    if (recorded.document.en_sha256 !== enParsed.sha256 || recorded.document.zh_sha256 !== zhParsed.sha256) {
      if (errors.length === 0) {
        errors.push(`${yamlRel}: document-level hash mismatch; re-run --write ${enRel}`);
      }
    }
  }

  return { base, errors, written: false };
}

function main() {
  const args = process.argv.slice(2).filter((a) => a !== "--");
  const writeMode = args.includes("--write");
  const filterArgs = args.filter((a) => a !== "--write");

  const bases = discoverPairBases(filterArgs);
  if (bases.length === 0) {
    console.error("No bilingual documentation pairs found matching scope.");
    process.exit(1);
  }

  let totalErrors = 0;
  for (const base of bases) {
    const result = verifyPair(base, { writeMode });
    if (result.errors.length > 0) {
      totalErrors += result.errors.length;
      console.error(`FAIL  ${base}`);
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
    } else if (result.written) {
      console.log(`WRITE ${base}.i18n.yaml`);
    } else {
      console.log(`PASS  ${base}`);
    }
  }

  if (totalErrors > 0) {
    console.error(`\nTranslation pairing check failed with ${totalErrors} error(s).`);
    process.exit(1);
  }

  console.log(`\nVerified ${bases.length} bilingual documentation pair(s).`);
}

main();
