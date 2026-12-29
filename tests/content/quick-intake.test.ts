import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildBaguCardMarkdown,
  parseCardMarkdown,
  parseExtractedCandidatesJson,
  slugifyTitle,
  validateSafeSlug,
} from "@/core/content";
import { saveQuickIntakeCard, syncContentDirectory } from "@/infrastructure/content";
import { createInitializedDb } from "@/infrastructure/db/client";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bagu-intake-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Quick Intake slug & path validation", () => {
  it("generates safe lowercase kebab-case slugs for ASCII and Chinese titles", () => {
    expect(slugifyTitle("FlashAttention & Online Softmax!")).toBe("flashattention-online-softmax");
    const zhSlug = slugifyTitle("为什么 RMSNorm 不减均值？");
    expect(zhSlug).toMatch(/^[a-z0-9][a-z0-9-]*$/);
    expect(zhSlug.length).toBeGreaterThanOrEqual(6);

    const shortSlug = slugifyTitle("AI");
    expect(shortSlug).toMatch(/^bagu-ai-[a-f0-9]{6}$/);
  });

  it("rejects path traversal and invalid slugs", () => {
    const badSlugs = [
      "../escape",
      "../../etc/passwd",
      "nested/card",
      "win\\path",
      "has%2fencoding",
      "has\0null",
      "-leading-hyphen",
      "UpperCase",
      "space here",
      "",
      "a".repeat(97),
    ];
    for (const slug of badSlugs) {
      expect(validateSafeSlug(slug).ok, `expected "${slug}" to fail`).toBe(false);
    }
    expect(validateSafeSlug("rms-norm-vs-layernorm")).toEqual({
      ok: true,
      slug: "rms-norm-vs-layernorm",
    });
  });
});

describe("buildBaguCardMarkdown", () => {
  it("generates valid Zod-compliant bagu card Markdown from 3-field input", () => {
    const built = buildBaguCardMarkdown({
      question: "Why does RMSNorm omit mean centering?",
      keyCriteria: "- Re-scaling invariance matters more than re-centering\n2. Faster fused kernel\n* Used in Llama",
      referenceNotes: "RMSNorm divides by sqrt(mean(x^2) + eps).",
      domain: "transformers",
      difficulty: "medium",
      timeBudgetMin: 12,
      tags: ["rmsnorm", "normalization"],
    });

    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.card.contentPath).toBe("bagu/why-does-rmsnorm-omit-mean-centering.md");

    const parsed = parseCardMarkdown(built.card.markdown, built.card.contentPath);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.card.frontmatter.type).toBe("bagu");
    expect(parsed.card.frontmatter.source).toBe("manual");
    expect(parsed.card.frontmatter.rubric).toHaveLength(3);
    expect(parsed.card.frontmatter.rubric[0]?.required).toBe(true);
    expect(parsed.card.frontmatter.rubric[2]?.required).toBe(false);
    expect(parsed.card.frontmatter.hints).toHaveLength(1);
  });

  it("rejects unsafe explicit slug during build", () => {
    const built = buildBaguCardMarkdown({
      question: "Valid question title",
      keyCriteria: "Key point one",
      referenceNotes: "",
      domain: "systems",
      difficulty: "hard",
      timeBudgetMin: 15,
      slug: "../evil",
      tags: [],
    });
    expect(built.ok).toBe(false);
  });
});

describe("parseExtractedCandidatesJson", () => {
  it("parses fenced JSON, wrapped { cards }, and skips invalid entries", () => {
    const raw = `Here are the extracted cards:\n\`\`\`json\n${JSON.stringify({
      cards: [
        {
          question: "Explain PagedAttention block tables",
          keyCriteria: ["Eliminates contiguous KV fragmentation", "Copy-on-write for prefix sharing"],
          referenceNotes: "vLLM virtual memory analogy",
          domain: "inference",
          difficulty: "hard",
          timeBudgetMin: 15,
        },
        {
          question: "x",
          keyCriteria: "too short",
        },
      ],
    })}\n\`\`\``;

    const candidates = parseExtractedCandidatesJson(raw);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.domain).toBe("inference");
    expect(candidates[0]?.keyCriteria).toContain("Copy-on-write");
  });

  it("returns empty array for malformed output", () => {
    expect(parseExtractedCandidatesJson("not json at all")).toEqual([]);
  });
});

describe("saveQuickIntakeCard & sync integration", () => {
  it("writes unique files into content/bagu and syncs into SQLite", async () => {
    const contentRoot = makeTempDir();
    const first = saveQuickIntakeCard(
      {
        question: "Compare AllReduce vs ReduceScatter",
        keyCriteria: "Bandwidth cost\nMemory footprint",
        referenceNotes: "Ring vs tree topology",
        domain: "systems",
        difficulty: "medium",
        timeBudgetMin: 15,
        tags: [],
      },
      { contentRoot },
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    // Duplicate auto-slug should allocate -2 instead of overwriting.
    const second = saveQuickIntakeCard(
      {
        question: "Compare AllReduce vs ReduceScatter",
        keyCriteria: "Latency term\nNVLink topology",
        referenceNotes: "",
        domain: "systems",
        difficulty: "hard",
        timeBudgetMin: 20,
        tags: [],
      },
      { contentRoot },
    );
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.card.slug).toBe(`${first.card.slug}-2`);

    // Explicit duplicate slug returns CONFLICT.
    const conflict = saveQuickIntakeCard(
      {
        question: "Another card",
        keyCriteria: "Point A",
        referenceNotes: "",
        domain: "systems",
        difficulty: "easy",
        timeBudgetMin: 10,
        slug: first.card.slug,
        tags: [],
      },
      { contentRoot },
    );
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.code).toBe("CONFLICT");

    const handle = await createInitializedDb(":memory:");
    try {
      const report = await syncContentDirectory(handle.db, { contentRoot });
      expect(report.ok).toBe(true);
      expect(report.added).toBe(2);
    } finally {
      handle.close();
    }
  });

  it("blocks symlink escape on content/bagu directory", () => {
    const contentRoot = makeTempDir();
    const outsideDir = makeTempDir();
    fs.symlinkSync(outsideDir, path.join(contentRoot, "bagu"));

    const res = saveQuickIntakeCard(
      {
        question: "Symlink escape attempt",
        keyCriteria: "Should be blocked",
        referenceNotes: "",
        domain: "systems",
        difficulty: "easy",
        timeBudgetMin: 10,
        tags: [],
      },
      { contentRoot },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("PATH_TRAVERSAL");
    expect(fs.readdirSync(outsideDir)).toEqual([]);
  });
});
