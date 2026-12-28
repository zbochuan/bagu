import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";

let handles: BaguDbHandle[] = [];
let tempDirs: string[] = [];

afterEach(() => {
  for (const h of handles) {
    h.close();
  }
  handles = [];
  for (const d of tempDirs) {
    fs.rmSync(d, { recursive: true, force: true });
  }
  tempDirs = [];
});

export async function setupEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bagu-sync-"));
  tempDirs.push(dir);
  const contentRoot = path.join(dir, "content");
  fs.mkdirSync(path.join(contentRoot, "ai-coding"), { recursive: true });
  fs.mkdirSync(path.join(contentRoot, "bagu"), { recursive: true });
  fs.mkdirSync(path.join(contentRoot, "cheatsheets"), { recursive: true });

  const handle = await createInitializedDb(path.join(dir, "test.db"));
  handles.push(handle);
  return { dir, contentRoot, handle };
}

export function makeCardMarkdown(opts: {
  cardId?: string;
  slug?: string;
  type?: string;
  title?: string;
  contentRevision?: number;
  rubricRevision?: number;
  skillIds?: string[];
  taskKey?: string;
  rubricCriteria?: string[];
  fixturesYaml?: string;
  cheatsheetRefsYaml?: string;
  body?: string;
  entrypoint?: string;
}): string {
  const cardId = opts.cardId ?? "attention.self";
  const slug = opts.slug ?? "self-attention";
  const type = opts.type ?? "ai_coding";
  const title = opts.title ?? "Scaled Dot-Product Self-Attention";
  const contentRev = opts.contentRevision ?? 1;
  const rubricRev = opts.rubricRevision ?? 1;
  const skills = opts.skillIds ?? ["attention.scaling", "tensor.mask_broadcast"];
  const taskKey = opts.taskKey ?? cardId;
  const criteria = opts.rubricCriteria ?? ["Explain scaling by sqrt(d_k)."];
  const entrypoint =
    opts.entrypoint ?? (type === "bagu" ? undefined : "scaled_dot_product_attention");

  return [
    "---",
    `card_id: ${cardId}`,
    `slug: ${slug}`,
    `type: ${type}`,
    `title: ${title}`,
    "domain: transformers",
    "difficulty: medium",
    "tags: [attention]",
    `content_revision: ${contentRev}`,
    `rubric_revision: ${rubricRev}`,
    "source: seed",
    "skill_ids:",
    ...skills.map((s) => `  - ${s}`),
    `task_key: ${taskKey}`,
    ...(entrypoint ? [`entrypoint: ${entrypoint}`] : []),
    "time_budget_min: 15",
    ...(opts.cheatsheetRefsYaml ? [opts.cheatsheetRefsYaml] : []),
    ...(opts.fixturesYaml ? [opts.fixturesYaml] : []),
    "rubric:",
    "  - id: scaling",
    `    skill_id: ${skills[0]}`,
    "    required: true",
    "    title: Scaling rationale",
    "    criteria:",
    ...criteria.map((c) => `      - "${c}"`),
    "---",
    "",
    opts.body ?? "# Self-Attention\n\nImplement scaled dot-product attention.",
    "",
  ].join("\n");
}
