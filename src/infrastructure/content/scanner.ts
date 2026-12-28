import fs from "node:fs";
import path from "node:path";
import type {
  CardSnapshotPayload,
  Cheatsheet,
  ParsedCard,
  SyncErrorItem,
} from "../../core/contracts/card";
import {
  isSafeRelativeContentPath,
  parseCardMarkdown,
  parseCheatsheetMarkdown,
  sha256Hex,
  toPosixRelativePath,
} from "../../core/content";

export const CARD_CATEGORY_DIRS = [
  "ai-coding",
  "leetcode",
  "bagu",
  "syntax-drills",
] as const;

export const CHEATSHEETS_DIR = "cheatsheets";

export interface ScannedCardEntry {
  card: ParsedCard;
  snapshotPayload: CardSnapshotPayload;
}

export interface ContentScanResult {
  ok: boolean;
  contentRoot: string;
  cards: ScannedCardEntry[];
  cheatsheets: Cheatsheet[];
  errors: SyncErrorItem[];
  fingerprint: string;
}

function isInsideRoot(realRoot: string, candidateRealPath: string): boolean {
  const rel = path.relative(realRoot, candidateRealPath);
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

interface DiscoveredFile {
  relPath: string;
  absPath: string;
  statKey: string;
}

function walkDirectorySafely(
  dirAbs: string,
  realRoot: string,
  errors: SyncErrorItem[],
  outFiles: DiscoveredFile[],
  visitedDirs: Set<string>,
): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  } catch (err) {
    errors.push({
      path: toPosixRelativePath(path.relative(realRoot, dirAbs) || "."),
      code: "PARSE_ERROR",
      message: `Failed to read directory: ${err instanceof Error ? err.message : String(err)}`,
    });
    return;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const childAbs = path.join(dirAbs, entry.name);
    const relPath = toPosixRelativePath(path.relative(realRoot, childAbs));

    if (!isSafeRelativeContentPath(relPath)) {
      errors.push({
        path: relPath,
        code: "PATH_TRAVERSAL",
        message: `Unsafe path detected: ${relPath}`,
      });
      continue;
    }

    let realChild: string;
    try {
      realChild = fs.realpathSync(childAbs);
    } catch (err) {
      errors.push({
        path: relPath,
        code: "PATH_TRAVERSAL",
        message: `Broken symlink or unreadable path: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    if (!isInsideRoot(realRoot, realChild)) {
      errors.push({
        path: relPath,
        code: "PATH_TRAVERSAL",
        message: `Path escapes content root (symlink or traversal): ${relPath}`,
      });
      continue;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(realChild);
    } catch (err) {
      errors.push({
        path: relPath,
        code: "PARSE_ERROR",
        message: `Failed to stat path: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    if (stat.isDirectory()) {
      if (visitedDirs.has(realChild)) {
        continue;
      }
      visitedDirs.add(realChild);
      walkDirectorySafely(childAbs, realRoot, errors, outFiles, visitedDirs);
    } else if (stat.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      outFiles.push({
        relPath,
        absPath: realChild,
        statKey: `${relPath}:${stat.size}:${Math.trunc(stat.mtimeMs)}`,
      });
    }
  }
}

export function computeContentFingerprint(contentRoot: string): string {
  const resolvedRoot = path.resolve(contentRoot);
  if (!fs.existsSync(resolvedRoot)) {
    return sha256Hex("missing");
  }
  const realRoot = fs.realpathSync(resolvedRoot);
  const files: DiscoveredFile[] = [];
  const errors: SyncErrorItem[] = [];
  const visitedDirs = new Set<string>([realRoot]);

  for (const dirName of [...CARD_CATEGORY_DIRS, CHEATSHEETS_DIR]) {
    const dirAbs = path.join(realRoot, dirName);
    if (!fs.existsSync(dirAbs)) continue;
    let realDir: string;
    try {
      realDir = fs.realpathSync(dirAbs);
    } catch {
      continue;
    }
    if (!isInsideRoot(realRoot, realDir)) continue;
    if (visitedDirs.has(realDir)) continue;
    visitedDirs.add(realDir);
    walkDirectorySafely(dirAbs, realRoot, errors, files, visitedDirs);
  }

  files.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return sha256Hex(files.map((f) => f.statKey).join("\n"));
}

function resolveSafeRefFile(
  realRoot: string,
  refPath: string,
  contextPath: string,
  cardId: string,
  field: "referenced_assets" | "cheatsheet_refs",
  errors: SyncErrorItem[],
): string | null {
  if (!isSafeRelativeContentPath(refPath)) {
    errors.push({
      path: contextPath,
      cardId,
      code: "PATH_TRAVERSAL",
      message: `Unsafe ${field} path: ${refPath}`,
    });
    return null;
  }

  const candidateAbs = path.resolve(realRoot, refPath);
  if (!isInsideRoot(realRoot, candidateAbs)) {
    errors.push({
      path: contextPath,
      cardId,
      code: "PATH_TRAVERSAL",
      message: `${field} path escapes content root: ${refPath}`,
    });
    return null;
  }

  if (!fs.existsSync(candidateAbs)) {
    return null;
  }

  let realTarget: string;
  try {
    realTarget = fs.realpathSync(candidateAbs);
  } catch {
    return null;
  }

  if (!isInsideRoot(realRoot, realTarget)) {
    errors.push({
      path: contextPath,
      cardId,
      code: "PATH_TRAVERSAL",
      message: `${field} symlink escapes content root: ${refPath}`,
    });
    return null;
  }

  return realTarget;
}

export function scanContentDirectory(contentRoot: string): ContentScanResult {
  const resolvedRoot = path.resolve(contentRoot);
  const errors: SyncErrorItem[] = [];
  const cards: ScannedCardEntry[] = [];
  const cheatsheets: Cheatsheet[] = [];

  if (!fs.existsSync(resolvedRoot)) {
    return {
      ok: false,
      contentRoot: resolvedRoot,
      cards: [],
      cheatsheets: [],
      errors: [
        {
          path: resolvedRoot,
          code: "PARSE_ERROR",
          message: `Content directory does not exist: ${resolvedRoot}`,
        },
      ],
      fingerprint: sha256Hex("missing"),
    };
  }

  const realRoot = fs.realpathSync(resolvedRoot);
  const visitedDirs = new Set<string>([realRoot]);
  const cardFiles: DiscoveredFile[] = [];
  const cheatsheetFiles: DiscoveredFile[] = [];

  // Scan cheatsheets first so cards can validate cheatsheet_refs by id or path.
  const csDir = path.join(realRoot, CHEATSHEETS_DIR);
  if (fs.existsSync(csDir)) {
    try {
      const realCsDir = fs.realpathSync(csDir);
      if (!isInsideRoot(realRoot, realCsDir)) {
        errors.push({
          path: CHEATSHEETS_DIR,
          code: "PATH_TRAVERSAL",
          message: "Cheatsheets directory escapes content root",
        });
      } else {
        visitedDirs.add(realCsDir);
        walkDirectorySafely(csDir, realRoot, errors, cheatsheetFiles, visitedDirs);
      }
    } catch (err) {
      errors.push({
        path: CHEATSHEETS_DIR,
        code: "PATH_TRAVERSAL",
        message: `Invalid cheatsheets directory: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const cheatsheetIds = new Set<string>();
  const cheatsheetPaths = new Set<string>();
  for (const file of cheatsheetFiles) {
    try {
      const raw = fs.readFileSync(file.absPath, "utf8");
      const sheet = parseCheatsheetMarkdown(raw, file.relPath);
      cheatsheets.push(sheet);
      cheatsheetIds.add(sheet.id);
      cheatsheetPaths.add(sheet.contentPath);
    } catch (err) {
      errors.push({
        path: file.relPath,
        code: "PARSE_ERROR",
        message: `Failed to parse cheatsheet: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // Scan card category directories.
  for (const category of CARD_CATEGORY_DIRS) {
    const dirAbs = path.join(realRoot, category);
    if (!fs.existsSync(dirAbs)) {
      continue;
    }
    try {
      const realDir = fs.realpathSync(dirAbs);
      if (!isInsideRoot(realRoot, realDir)) {
        errors.push({
          path: category,
          code: "PATH_TRAVERSAL",
          message: `Category directory '${category}' escapes content root`,
        });
        continue;
      }
      if (!visitedDirs.has(realDir)) {
        visitedDirs.add(realDir);
        walkDirectorySafely(dirAbs, realRoot, errors, cardFiles, visitedDirs);
      }
    } catch (err) {
      errors.push({
        path: category,
        code: "PATH_TRAVERSAL",
        message: `Invalid category directory '${category}': ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // Parse and validate every card file (collect ALL errors before aborting).
  for (const file of cardFiles) {
    let raw: string;
    try {
      raw = fs.readFileSync(file.absPath, "utf8");
    } catch (err) {
      errors.push({
        path: file.relPath,
        code: "PARSE_ERROR",
        message: `Failed to read card file: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    // First pass parse without asset hashes to extract & validate references.
    const initialParse = parseCardMarkdown(raw, file.relPath);
    if (!initialParse.ok) {
      errors.push(...initialParse.errors);
      continue;
    }

    const fm = initialParse.card.frontmatter;
    let refFailed = false;

    // Validate cheatsheet references exist (accept either cheatsheet id or relative path).
    for (const ref of fm.cheatsheet_refs) {
      if (cheatsheetIds.has(ref) || cheatsheetPaths.has(ref)) {
        continue;
      }
      const resolved = resolveSafeRefFile(
        realRoot,
        ref,
        file.relPath,
        fm.card_id,
        "cheatsheet_refs",
        errors,
      );
      if (!resolved) {
        // Also check under cheatsheets/<ref>.md if user passed basename without dir.
        const fallback = ref.endsWith(".md")
          ? `${CHEATSHEETS_DIR}/${ref}`
          : `${CHEATSHEETS_DIR}/${ref}.md`;
        if (!cheatsheetPaths.has(fallback)) {
          errors.push({
            path: file.relPath,
            cardId: fm.card_id,
            code: "INVALID_REFERENCE",
            message: `Referenced cheatsheet not found: '${ref}'`,
          });
          refFailed = true;
        }
      }
    }

    // Validate & hash referenced_assets (ADR-0008 §1: hash referenced assets).
    const assetHashes: Record<string, string> = {};
    for (const assetRef of fm.referenced_assets) {
      const resolvedAsset = resolveSafeRefFile(
        realRoot,
        assetRef,
        file.relPath,
        fm.card_id,
        "referenced_assets",
        errors,
      );
      if (!resolvedAsset) {
        errors.push({
          path: file.relPath,
          cardId: fm.card_id,
          code: "INVALID_REFERENCE",
          message: `Referenced asset not found: '${assetRef}'`,
        });
        refFailed = true;
        continue;
      }
      try {
        const bytes = fs.readFileSync(resolvedAsset);
        assetHashes[assetRef] = sha256Hex(bytes);
      } catch (err) {
        errors.push({
          path: file.relPath,
          cardId: fm.card_id,
          code: "INVALID_REFERENCE",
          message: `Failed to read referenced asset '${assetRef}': ${err instanceof Error ? err.message : String(err)}`,
        });
        refFailed = true;
      }
    }

    if (refFailed) {
      continue;
    }

    if (Object.keys(assetHashes).length > 0) {
      const withAssets = parseCardMarkdown(raw, file.relPath, assetHashes);
      if (!withAssets.ok) {
        errors.push(...withAssets.errors);
        continue;
      }
      cards.push({
        card: withAssets.card,
        snapshotPayload: withAssets.snapshotPayload,
      });
    } else {
      cards.push({
        card: initialParse.card,
        snapshotPayload: initialParse.snapshotPayload,
      });
    }
  }

  const allFiles = [...cheatsheetFiles, ...cardFiles].sort((a, b) =>
    a.relPath.localeCompare(b.relPath),
  );
  const fingerprint = sha256Hex(allFiles.map((f) => f.statKey).join("\n"));

  return {
    ok: errors.length === 0,
    contentRoot: realRoot,
    cards,
    cheatsheets,
    errors,
    fingerprint,
  };
}
