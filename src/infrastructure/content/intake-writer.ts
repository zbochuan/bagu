// @see doc/subsystems/content-and-cards.md
import fs from "node:fs";
import path from "node:path";
import {
  buildBaguCardMarkdown,
  slugifyTitle,
  validateSafeSlug,
  type QuickIntakeCardInput,
} from "../../core/content/intake";
import { CARD_CATEGORY_DIRS } from "./scanner";

export interface SavedIntakeCard {
  cardId: string;
  slug: string;
  contentPath: string;
  absolutePath: string;
  markdown: string;
}

export type SaveIntakeResult =
  | { ok: true; card: SavedIntakeCard }
  | { ok: false; code: "INVALID_INPUT" | "PATH_TRAVERSAL" | "CONFLICT" | "IO_ERROR"; error: string };

function isStrictlyInside(realParent: string, candidate: string): boolean {
  const rel = path.relative(realParent, candidate);
  return (
    rel.length > 0 &&
    rel !== "." &&
    rel !== ".." &&
    !rel.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(rel)
  );
}

function resolveSafeBaguDir(
  contentRoot: string,
): { ok: true; realRoot: string; realBaguDir: string } | { ok: false; error: string } {
  const resolvedRoot = path.resolve(contentRoot);
  fs.mkdirSync(resolvedRoot, { recursive: true });
  const realRoot = fs.realpathSync(resolvedRoot);

  const baguCandidate = path.join(realRoot, "bagu");
  if (fs.existsSync(baguCandidate)) {
    const realBaguDir = fs.realpathSync(baguCandidate);
    if (!isStrictlyInside(realRoot, realBaguDir)) {
      return { ok: false, error: "bagu directory escapes content root." };
    }
    const stat = fs.statSync(realBaguDir);
    if (!stat.isDirectory()) {
      return { ok: false, error: "content/bagu is not a directory." };
    }
    return { ok: true, realRoot, realBaguDir };
  }

  fs.mkdirSync(baguCandidate, { recursive: false });
  const realBaguDir = fs.realpathSync(baguCandidate);
  if (!isStrictlyInside(realRoot, realBaguDir)) {
    return { ok: false, error: "bagu directory escapes content root." };
  }
  return { ok: true, realRoot, realBaguDir };
}

function collectFilesystemSlugs(realRoot: string): Set<string> {
  const slugs = new Set<string>();
  const walk = (dirAbs: string, visited: Set<string>) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const childAbs = path.join(dirAbs, entry.name);
      let realChild: string;
      try {
        realChild = fs.realpathSync(childAbs);
      } catch {
        continue;
      }
      if (!isStrictlyInside(realRoot, realChild)) continue;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(realChild);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        if (!visited.has(realChild)) {
          visited.add(realChild);
          walk(realChild, visited);
        }
      } else if (stat.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        slugs.add(entry.name.slice(0, -3).toLowerCase());
        try {
          const head = fs.readFileSync(realChild, "utf8").slice(0, 1024);
          const match = head.match(/^slug:\s*["']?([a-z0-9][a-z0-9-]*)["']?\s*$/im);
          if (match?.[1]) {
            slugs.add(match[1].toLowerCase());
          }
        } catch {
          // Ignore unreadable frontmatter here; full sync validates everything.
        }
      }
    }
  };

  const visited = new Set<string>([realRoot]);
  for (const dirName of CARD_CATEGORY_DIRS) {
    const dirAbs = path.join(realRoot, dirName);
    if (!fs.existsSync(dirAbs)) continue;
    try {
      const realDir = fs.realpathSync(dirAbs);
      if (isStrictlyInside(realRoot, realDir) && !visited.has(realDir)) {
        visited.add(realDir);
        walk(realDir, visited);
      }
    } catch {
      // Ignore unsafe category directory; full sync reports traversal errors.
    }
  }
  return slugs;
}

export function saveQuickIntakeCard(
  input: QuickIntakeCardInput,
  options: { contentRoot?: string; reservedSlugs?: ReadonlySet<string> } = {},
): SaveIntakeResult {
  const contentRoot = options.contentRoot ?? path.join(process.cwd(), "content");
  const hasExplicitSlug = Boolean(input.slug && input.slug.trim().length > 0);

  if (hasExplicitSlug) {
    const check = validateSafeSlug(input.slug!);
    if (!check.ok) {
      return { ok: false, code: "PATH_TRAVERSAL", error: check.error };
    }
  }

  let dirs: { ok: true; realRoot: string; realBaguDir: string };
  try {
    const resolved = resolveSafeBaguDir(contentRoot);
    if (!resolved.ok) {
      return { ok: false, code: "PATH_TRAVERSAL", error: resolved.error };
    }
    dirs = resolved;
  } catch (err) {
    return {
      ok: false,
      code: "IO_ERROR",
      error: err instanceof Error ? err.message : "Failed to prepare content/bagu directory.",
    };
  }

  const takenSlugs = collectFilesystemSlugs(dirs.realRoot);
  if (options.reservedSlugs) {
    for (const s of options.reservedSlugs) {
      takenSlugs.add(s.trim().toLowerCase());
    }
  }

  const baseSlug = hasExplicitSlug ? input.slug!.trim() : slugifyTitle(input.question);
  const maxAttempts = hasExplicitSlug ? 1 : 50;

  for (let i = 0; i < maxAttempts; i += 1) {
    const suffix = i === 0 ? "" : `-${i + 1}`;
    const maxBaseLen = 96 - suffix.length;
    const candidateSlug =
      i === 0 ? baseSlug : `${baseSlug.slice(0, maxBaseLen).replace(/-+$/g, "")}${suffix}`;

    if (takenSlugs.has(candidateSlug.toLowerCase())) {
      if (hasExplicitSlug) {
        return {
          ok: false,
          code: "CONFLICT",
          error: `A card with slug "${candidateSlug}" already exists in the library.`,
        };
      }
      continue;
    }

    const built = buildBaguCardMarkdown(input, { slugOverride: candidateSlug });
    if (!built.ok) {
      return { ok: false, code: "INVALID_INPUT", error: built.error };
    }

    const fileName = `${built.card.slug}.md`;
    const targetPath = path.resolve(dirs.realBaguDir, fileName);
    if (
      !isStrictlyInside(dirs.realBaguDir, targetPath) ||
      path.dirname(targetPath) !== dirs.realBaguDir ||
      path.basename(targetPath) !== fileName
    ) {
      return { ok: false, code: "PATH_TRAVERSAL", error: "Resolved target path escapes content/bagu." };
    }

    try {
      fs.writeFileSync(targetPath, built.card.markdown, {
        encoding: "utf8",
        flag: "wx",
      });
      return {
        ok: true,
        card: {
          cardId: built.card.cardId,
          slug: built.card.slug,
          contentPath: built.card.contentPath,
          absolutePath: targetPath,
          markdown: built.card.markdown,
        },
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EEXIST") {
        takenSlugs.add(candidateSlug.toLowerCase());
        if (hasExplicitSlug) {
          return {
            ok: false,
            code: "CONFLICT",
            error: `A card with slug "${candidateSlug}" already exists.`,
          };
        }
        continue;
      }
      return {
        ok: false,
        code: "IO_ERROR",
        error: err instanceof Error ? err.message : "Failed to write card file.",
      };
    }
  }

  return {
    ok: false,
    code: "CONFLICT",
    error: "Could not allocate a unique filename for this card.",
  };
}

export function deleteIntakeFileSafe(absPath: string, contentRoot?: string): void {
  try {
    const root = contentRoot ?? path.join(process.cwd(), "content");
    const realRoot = fs.realpathSync(path.resolve(root));
    const realBaguDir = fs.realpathSync(path.join(realRoot, "bagu"));
    const realTarget = fs.realpathSync(absPath);
    if (
      isStrictlyInside(realBaguDir, realTarget) &&
      path.dirname(realTarget) === realBaguDir &&
      realTarget.endsWith(".md")
    ) {
      fs.unlinkSync(realTarget);
    }
  } catch {
    // Best-effort cleanup
  }
}
