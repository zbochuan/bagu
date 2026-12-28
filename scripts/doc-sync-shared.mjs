import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function toPosix(p) {
  return p.split(path.sep).join("/");
}

export function normalizeNewlines(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function sha256Text(text) {
  return crypto.createHash("sha256").update(normalizeNewlines(text), "utf8").digest("hex");
}

export function sha256File(absPath) {
  const bytes = fs.readFileSync(absPath);
  if (bytes.includes(0)) {
    return crypto.createHash("sha256").update(bytes).digest("hex");
  }
  return sha256Text(bytes.toString("utf8"));
}

const IGNORED_DIRS = new Set([
  ".git",
  ".next",
  "node_modules",
  "data",
  "test-results",
  "playwright-report",
  ".venv",
  ".pytest_cache",
  "__pycache__",
]);

export function walkRepoFiles(rootDir, relSubdir = "", out = []) {
  const absDir = relSubdir ? path.join(rootDir, relSubdir) : rootDir;
  if (!fs.existsSync(absDir)) return out;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const rel = relSubdir ? `${relSubdir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      walkRepoFiles(rootDir, rel, out);
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

export function globToRegExp(glob) {
  let re = "^";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*" && glob[i + 1] === "*") {
      if (glob[i + 2] === "/") {
        re += "(?:.+/)?";
        i += 2;
      } else {
        re += ".*";
        i += 1;
      }
    } else if (ch === "*") {
      re += "[^/]*";
    } else if (ch === "?") {
      re += "[^/]";
    } else if ("+.^$|()[]{}".includes(ch)) {
      re += `\\${ch}`;
    } else {
      re += ch;
    }
  }
  re += "$";
  return new RegExp(re);
}

export function matchesAnyGlob(relPath, globs) {
  return globs.some((g) => globToRegExp(g).test(relPath));
}

/**
 * GitHub-compatible heading slug preserving Unicode letters/digits, underscores, and hyphens.
 */
export function githubSlug(rawHeading) {
  const stripped = rawHeading
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*_~]/g, "")
    .trim();
  return stripped
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_ -]/gu, "")
    .replace(/\s+/g, "-");
}

/**
 * Extract fenced code blocks with 1-based opening line numbers.
 */
export function extractFences(markdown) {
  const lines = normalizeNewlines(markdown).split("\n");
  const fences = [];
  let active = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (!active) {
      if (match) {
        active = {
          markerChar: match[1][0],
          markerLen: match[1].length,
          info: match[2].trim().replace(/\s+/g, " "),
          line: i + 1,
          codeLines: [],
        };
      }
    } else if (
      match &&
      match[1][0] === active.markerChar &&
      match[1].length >= active.markerLen &&
      match[2].trim() === ""
    ) {
      fences.push({
        info: active.info,
        line: active.line,
        closed: true,
        code: active.codeLines.join("\n"),
      });
      active = null;
    } else {
      active.codeLines.push(line);
    }
  }

  if (active) {
    fences.push({
      info: active.info,
      line: active.line,
      closed: false,
      code: active.codeLines.join("\n"),
    });
  }
  return fences;
}

/**
 * Extract all valid heading/HTML anchor slugs and fence-free lines with 1-based line numbers.
 */
export function scanMarkdownOutsideFences(markdown) {
  const lines = normalizeNewlines(markdown).split("\n");
  const anchors = new Set();
  const slugCounts = new Map();
  const proseLines = [];

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (match) {
      if (!inFence) {
        inFence = true;
        fenceChar = match[1][0];
        fenceLen = match[1].length;
      } else if (match[1][0] === fenceChar && match[1].length >= fenceLen && match[2].trim() === "") {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }
    if (inFence) continue;

    proseLines.push({ lineNo: i + 1, text: line });

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (heading) {
      const base = githubSlug(heading[2]);
      if (base) {
        let candidate = base;
        let bump = slugCounts.get(base) ?? 0;
        while (anchors.has(candidate)) {
          bump += 1;
          candidate = `${base}-${bump}`;
        }
        slugCounts.set(base, bump);
        anchors.add(candidate);
      }
    }

    const withoutComments = line.replace(/<!--[\s\S]*?-->/g, "");
    for (const idMatch of withoutComments.matchAll(/<a\s+[^>]*id=["']([^"']+)["']/gi)) {
      if (idMatch[1]) anchors.add(idMatch[1]);
    }
  }

  return { anchors, proseLines };
}

/**
 * Parse a tagged Markdown pipe table immediately following `<!-- catalog:<tag> -->`.
 */
export function extractCatalogTable(markdown, tag) {
  const lines = normalizeNewlines(markdown).split("\n");
  const marker = `<!-- catalog:${tag} -->`;
  const markerIdx = lines.findIndex((l) => l.trim() === marker);
  if (markerIdx === -1) return null;

  let i = markerIdx + 1;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i + 1 >= lines.length || !lines[i].includes("|")) return null;

  const parseRow = (rowLine) =>
    rowLine
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = parseRow(lines[i]);
  const sep = parseRow(lines[i + 1]);
  if (!sep.every((c) => /^:?-{3,}:?$/.test(c))) return null;

  const rows = [];
  for (let r = i + 2; r < lines.length; r++) {
    const trimmed = lines[r].trim();
    if (!trimmed || trimmed.startsWith("<!--") || !trimmed.includes("|")) break;
    rows.push(parseRow(trimmed));
  }
  return { headers, rows, line: markerIdx + 1 };
}
