import fs from "node:fs";
import path from "node:path";
import type { Cheatsheet } from "../../core/contracts/card";
import {
  isSafeRelativeContentPath,
  parseCheatsheetMarkdown,
  toPosixRelativePath,
} from "../../core/content";
import { CHEATSHEETS_DIR } from "./scanner";

function isInsideRoot(realRoot: string, candidateReal: string): boolean {
  const rel = path.relative(realRoot, candidateReal);
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

export function loadCheatsheets(
  contentRoot: string = path.join(process.cwd(), "content"),
): Cheatsheet[] {
  const resolvedRoot = path.resolve(contentRoot);
  if (!fs.existsSync(resolvedRoot)) {
    return [];
  }
  const realRoot = fs.realpathSync(resolvedRoot);
  const csDir = path.join(realRoot, CHEATSHEETS_DIR);
  if (!fs.existsSync(csDir)) {
    return [];
  }
  const realCsDir = fs.realpathSync(csDir);
  if (!isInsideRoot(realRoot, realCsDir)) {
    return [];
  }

  const sheets: Cheatsheet[] = [];
  const entries = fs
    .readdirSync(realCsDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith(".") || !entry.name.toLowerCase().endsWith(".md")) {
      continue;
    }
    const absPath = path.join(realCsDir, entry.name);
    let realFile: string;
    try {
      realFile = fs.realpathSync(absPath);
    } catch {
      continue;
    }
    if (!isInsideRoot(realRoot, realFile)) {
      continue;
    }
    const relPath = toPosixRelativePath(path.relative(realRoot, absPath));
    if (!isSafeRelativeContentPath(relPath)) {
      continue;
    }
    const stat = fs.statSync(realFile);
    if (!stat.isFile()) {
      continue;
    }
    const raw = fs.readFileSync(realFile, "utf8");
    sheets.push(parseCheatsheetMarkdown(raw, relPath));
  }

  return sheets;
}

export function loadCheatsheetByRef(
  ref: string,
  contentRoot: string = path.join(process.cwd(), "content"),
): Cheatsheet | null {
  if (!isSafeRelativeContentPath(ref)) {
    return null;
  }
  const sheets = loadCheatsheets(contentRoot);
  const normalized = toPosixRelativePath(ref);
  return (
    sheets.find(
      (s) =>
        s.id === normalized ||
        s.contentPath === normalized ||
        s.contentPath === `${CHEATSHEETS_DIR}/${normalized}` ||
        s.contentPath === `${CHEATSHEETS_DIR}/${normalized}.md`,
    ) ?? null
  );
}
