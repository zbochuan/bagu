import { parseDocument } from "yaml";
import {
  CardFrontmatterSchema,
  CheatsheetSchema,
  type CardSnapshotPayload,
  type Cheatsheet,
  type ParsedCard,
  type SyncErrorItem,
} from "../contracts/card";
import { computeCardHashes, sha256Hex } from "./hash";
import {
  findForbiddenExecutableKeys,
  isSafeRelativeContentPath,
} from "./validation";

export type ParseCardResult =
  | {
      ok: true;
      card: ParsedCard;
      snapshotPayload: CardSnapshotPayload;
    }
  | {
      ok: false;
      errors: SyncErrorItem[];
    };

function extractFrontmatter(rawContent: string): {
  yamlText: string | null;
  bodyMarkdown: string;
  error?: string;
} {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return {
      yamlText: null,
      bodyMarkdown: normalized,
      error: "Missing opening YAML frontmatter delimiter ('---')",
    };
  }

  const closingIndex = normalized.indexOf("\n---\n", 4);
  const closingEofIndex =
    closingIndex === -1 && normalized.endsWith("\n---")
      ? normalized.length - 4
      : -1;

  const endIdx = closingIndex !== -1 ? closingIndex : closingEofIndex;
  if (endIdx === -1) {
    return {
      yamlText: null,
      bodyMarkdown: normalized,
      error: "Missing closing YAML frontmatter delimiter ('---')",
    };
  }

  const yamlText = normalized.slice(4, endIdx);
  const bodyStart = closingIndex !== -1 ? endIdx + 5 : endIdx + 4;
  const bodyMarkdown = normalized.slice(bodyStart).trimStart();
  return { yamlText, bodyMarkdown };
}

export function parseCardMarkdown(
  rawContent: string,
  contentPath: string,
  assetHashes: Record<string, string> = {},
): ParseCardResult {
  const errors: SyncErrorItem[] = [];

  if (!isSafeRelativeContentPath(contentPath)) {
    return {
      ok: false,
      errors: [
        {
          path: contentPath,
          code: "PATH_TRAVERSAL",
          message: `Unsafe card path outside content root: ${contentPath}`,
        },
      ],
    };
  }

  const extracted = extractFrontmatter(rawContent);
  if (extracted.error || extracted.yamlText === null) {
    return {
      ok: false,
      errors: [
        {
          path: contentPath,
          code: "PARSE_ERROR",
          message: extracted.error ?? "Failed to extract frontmatter",
        },
      ],
    };
  }

  const doc = parseDocument(extracted.yamlText, { uniqueKeys: true });
  if (doc.errors.length > 0) {
    return {
      ok: false,
      errors: doc.errors.map((err) => ({
        path: contentPath,
        code: "PARSE_ERROR",
        message: `YAML parse error: ${err.message}`,
      })),
    };
  }

  const rawFrontmatter = doc.toJS({ maxAliasCount: 25 }) as unknown;
  if (
    rawFrontmatter === null ||
    typeof rawFrontmatter !== "object" ||
    Array.isArray(rawFrontmatter)
  ) {
    return {
      ok: false,
      errors: [
        {
          path: contentPath,
          code: "VALIDATION_ERROR",
          message: "Frontmatter must be a YAML mapping/object",
        },
      ],
    };
  }

  const rawObj = rawFrontmatter as Record<string, unknown>;
  const rawCardId =
    typeof rawObj.card_id === "string" ? rawObj.card_id : undefined;

  // Check executable fixture keys BEFORE strict Zod schema validation so callers
  // receive the specific EXECUTABLE_FIXTURE error code (ADR-0006 / ADR-0008).
  if (rawObj.fixtures !== undefined) {
    const forbiddenHits = findForbiddenExecutableKeys(rawObj.fixtures, "fixtures");
    if (forbiddenHits.length > 0) {
      errors.push({
        path: contentPath,
        cardId: rawCardId,
        code: "EXECUTABLE_FIXTURE",
        message: `Forbidden executable key(s) in fixtures: ${forbiddenHits.join(", ")}`,
      });
    }
  }

  // Validate reference paths for traversal before schema validation.
  for (const field of ["cheatsheet_refs", "referenced_assets"] as const) {
    const refs = rawObj[field];
    if (Array.isArray(refs)) {
      for (const ref of refs) {
        if (typeof ref === "string" && !isSafeRelativeContentPath(ref)) {
          errors.push({
            path: contentPath,
            cardId: rawCardId,
            code: "PATH_TRAVERSAL",
            message: `Unsafe path in ${field}: ${ref}`,
          });
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const parsed = CardFrontmatterSchema.safeParse(rawFrontmatter);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const issuePath = issue.path.join(".");
      errors.push({
        path: contentPath,
        cardId: rawCardId,
        code: "VALIDATION_ERROR",
        message: issuePath ? `${issuePath}: ${issue.message}` : issue.message,
      });
    }
    return { ok: false, errors };
  }

  const frontmatter = parsed.data;

  // Validate duplicate fixture IDs
  const fixtureIds = new Set<string>();
  for (const fixture of frontmatter.fixtures) {
    if (fixtureIds.has(fixture.id)) {
      errors.push({
        path: contentPath,
        cardId: frontmatter.card_id,
        code: "VALIDATION_ERROR",
        message: `Duplicate fixture id '${fixture.id}' within card`,
      });
    }
    fixtureIds.add(fixture.id);
  }

  // Validate duplicate rubric criterion IDs
  const criterionIds = new Set<string>();
  for (const criterion of frontmatter.rubric) {
    if (criterionIds.has(criterion.id)) {
      errors.push({
        path: contentPath,
        cardId: frontmatter.card_id,
        code: "VALIDATION_ERROR",
        message: `Duplicate rubric criterion id '${criterion.id}' within card`,
      });
    }
    criterionIds.add(criterion.id);
  }

  // Cards with runnable fixtures must specify an entrypoint.
  if (frontmatter.fixtures.length > 0 && !frontmatter.entrypoint) {
    errors.push({
      path: contentPath,
      cardId: frontmatter.card_id,
      code: "VALIDATION_ERROR",
      message: "Card defines fixtures but is missing required 'entrypoint'",
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const hashes = computeCardHashes(
    frontmatter,
    extracted.bodyMarkdown,
    assetHashes,
  );

  return {
    ok: true,
    card: {
      frontmatter,
      bodyMarkdown: extracted.bodyMarkdown,
      contentPath,
      contentHash: hashes.contentHash,
      rubricHash: hashes.rubricHash,
      fixturesHash: hashes.fixturesHash,
      snapshotDigest: hashes.snapshotDigest,
      assetHashes: { ...assetHashes },
    },
    snapshotPayload: hashes.snapshotPayload,
  };
}

export function parseCheatsheetMarkdown(
  rawContent: string,
  contentPath: string,
): Cheatsheet {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  const baseName = contentPath.split("/").pop() ?? contentPath;
  const stem = baseName.replace(/\.md$/i, "");

  let id = stem;
  let title = stem
    .split(/[-_]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
  let domain = "general";
  let tags: string[] = [];
  let bodyMarkdown = normalized;

  if (normalized.startsWith("---\n")) {
    const extracted = extractFrontmatter(normalized);
    if (!extracted.error && extracted.yamlText !== null) {
      const doc = parseDocument(extracted.yamlText, { uniqueKeys: true });
      if (doc.errors.length === 0) {
        const meta = doc.toJS() as Record<string, unknown> | null;
        if (meta && typeof meta === "object" && !Array.isArray(meta)) {
          if (typeof meta.id === "string" && meta.id.trim()) {
            id = meta.id.trim();
          }
          if (typeof meta.title === "string" && meta.title.trim()) {
            title = meta.title.trim();
          }
          if (typeof meta.domain === "string" && meta.domain.trim()) {
            domain = meta.domain.trim();
          }
          if (Array.isArray(meta.tags)) {
            tags = meta.tags.filter((t): t is string => typeof t === "string");
          }
        }
        bodyMarkdown = extracted.bodyMarkdown;
      }
    }
  } else {
    const headingMatch = bodyMarkdown.match(/^#\s+(.+)$/m);
    if (headingMatch?.[1]) {
      title = headingMatch[1].trim();
    }
  }

  return CheatsheetSchema.parse({
    id,
    title,
    domain,
    tags,
    contentPath,
    bodyMarkdown,
    contentHash: sha256Hex(normalized),
  });
}
