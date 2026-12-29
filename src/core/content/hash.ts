import { createHash } from "node:crypto";
import type {
  CardFrontmatter,
  CardSnapshotPayload,
} from "../contracts/card";

export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return JSON.stringify(String(value));
    }
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : canonicalizeJson(item))).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    const entries = keys.map(
      (key) => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`,
    );
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(String(value));
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export interface ComputedCardHashes {
  contentHash: string;
  rubricHash: string;
  fixturesHash: string;
  snapshotDigest: string;
  snapshotPayload: CardSnapshotPayload;
}

export function buildSnapshotPayload(
  frontmatter: CardFrontmatter,
  bodyMarkdown: string,
): CardSnapshotPayload {
  return {
    card_id: frontmatter.card_id,
    content_revision: frontmatter.content_revision,
    rubric_revision: frontmatter.rubric_revision,
    type: frontmatter.type,
    title: frontmatter.title,
    domain: frontmatter.domain,
    difficulty: frontmatter.difficulty,
    task_key: frontmatter.task_key,
    skill_ids: [...frontmatter.skill_ids],
    ...(frontmatter.entrypoint !== undefined
      ? { entrypoint: frontmatter.entrypoint }
      : {}),
    prompt_markdown: bodyMarkdown,
    starter_code: frontmatter.starter_code,
    solution_code: frontmatter.solution_code,
    fixtures: frontmatter.fixtures,
    rubric: frontmatter.rubric,
    follow_up_prompts: frontmatter.follow_up_prompts,
    cheatsheet_refs: frontmatter.cheatsheet_refs,
    hints: frontmatter.hints,
    time_budget_min: frontmatter.time_budget_min,
    ...(frontmatter.reference_answer !== undefined
      ? { reference_answer: frontmatter.reference_answer }
      : {}),
  };
}

export function computeCardHashes(
  frontmatter: CardFrontmatter,
  bodyMarkdown: string,
  assetHashes: Record<string, string> = {},
): ComputedCardHashes {
  const normalizedAssets = Object.fromEntries(
    Object.keys(assetHashes)
      .sort()
      .map((key) => [key, assetHashes[key]]),
  );

  const contentHash = sha256Hex(
    canonicalizeJson({
      body_markdown: bodyMarkdown,
      title: frontmatter.title,
      domain: frontmatter.domain,
      difficulty: frontmatter.difficulty,
      tags: frontmatter.tags,
      type: frontmatter.type,
      starter_code: frontmatter.starter_code,
      solution_code: frontmatter.solution_code,
      entrypoint: frontmatter.entrypoint ?? null,
      time_budget_min: frontmatter.time_budget_min,
      follow_up_prompts: frontmatter.follow_up_prompts,
      cheatsheet_refs: frontmatter.cheatsheet_refs,
      hints: frontmatter.hints,
      referenced_assets: frontmatter.referenced_assets,
      asset_hashes: normalizedAssets,
      ...(frontmatter.reference_answer !== undefined
        ? { reference_answer: frontmatter.reference_answer }
        : {}),
    }),
  );

  const rubricHash = sha256Hex(
    canonicalizeJson({
      rubric: frontmatter.rubric,
      skill_ids: frontmatter.skill_ids,
      task_key: frontmatter.task_key,
    }),
  );

  const fixturesHash = sha256Hex(
    canonicalizeJson({
      fixtures: frontmatter.fixtures,
      entrypoint: frontmatter.entrypoint ?? null,
    }),
  );

  const snapshotPayload = buildSnapshotPayload(frontmatter, bodyMarkdown);

  const snapshotDigest = sha256Hex(
    canonicalizeJson({
      card_id: frontmatter.card_id,
      content_revision: frontmatter.content_revision,
      rubric_revision: frontmatter.rubric_revision,
      content_hash: contentHash,
      rubric_hash: rubricHash,
      fixtures_hash: fixturesHash,
      asset_hashes: normalizedAssets,
    }),
  );

  return {
    contentHash,
    rubricHash,
    fixturesHash,
    snapshotDigest,
    snapshotPayload,
  };
}

export function computeManifestHash(
  entries: Array<{ contentPath: string; cardId: string; snapshotDigest: string }>,
): string {
  const sorted = [...entries].sort((a, b) =>
    a.cardId === b.cardId
      ? a.contentPath.localeCompare(b.contentPath)
      : a.cardId.localeCompare(b.cardId),
  );
  return sha256Hex(canonicalizeJson(sorted));
}
