import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { cards } from "@/infrastructure/db/schema";
import { syncContentDirectory } from "@/infrastructure/content";

import { setupEnv, makeCardMarkdown } from "./sync-fixtures";

describe("Content Sync Engine (ADR-0008)", () => {
  it("rejects duplicate card_id without modifying prior SQLite index", async () => {
    const { contentRoot, handle } = await setupEnv();
    fs.writeFileSync(
      path.join(contentRoot, "ai-coding", "a.md"),
      makeCardMarkdown({ cardId: "attention.self", slug: "self-attention-a" }),
    );
    expect((await syncContentDirectory(handle.db, { contentRoot })).ok).toBe(true);

    // Add duplicate card_id
    fs.writeFileSync(
      path.join(contentRoot, "ai-coding", "b.md"),
      makeCardMarkdown({ cardId: "attention.self", slug: "self-attention-b" }),
    );

    const report = await syncContentDirectory(handle.db, { contentRoot });
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.code === "DUPLICATE_ID")).toBe(true);

    const rows = await handle.db.select().from(cards);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.slug).toBe("self-attention-a");
  });

  it("rejects path traversal refs and symlink escapes outside content root", async () => {
    const { dir, contentRoot, handle } = await setupEnv();
    fs.writeFileSync(
      path.join(contentRoot, "ai-coding", "valid.md"),
      makeCardMarkdown({ cardId: "attention.self", slug: "self-attention" }),
    );
    expect((await syncContentDirectory(handle.db, { contentRoot })).ok).toBe(true);

    // 1. Traversal inside cheatsheet_refs
    const traversalFile = path.join(contentRoot, "ai-coding", "bad-ref.md");
    fs.writeFileSync(
      traversalFile,
      makeCardMarkdown({
        cardId: "bad.traversal",
        slug: "bad-traversal",
        cheatsheetRefsYaml: "cheatsheet_refs:\n  - ../secret.md",
      }),
    );
    const refReport = await syncContentDirectory(handle.db, { contentRoot });
    expect(refReport.ok).toBe(false);
    expect(refReport.errors.some((e) => e.code === "PATH_TRAVERSAL")).toBe(true);
    fs.unlinkSync(traversalFile);

    // 2. Symlink escaping content root
    const outsideFile = path.join(dir, "outside.md");
    fs.writeFileSync(
      outsideFile,
      makeCardMarkdown({ cardId: "bad.symlink", slug: "bad-symlink" }),
    );
    const symlinkPath = path.join(contentRoot, "ai-coding", "escape.md");
    fs.symlinkSync(outsideFile, symlinkPath);

    const symReport = await syncContentDirectory(handle.db, { contentRoot });
    expect(symReport.ok).toBe(false);
    expect(symReport.errors.some((e) => e.code === "PATH_TRAVERSAL")).toBe(true);

    const rows = await handle.db.select().from(cards);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe("attention.self");
  });

  it("rejects executable fixture keys without altering prior index", async () => {
    const { contentRoot, handle } = await setupEnv();
    fs.writeFileSync(
      path.join(contentRoot, "ai-coding", "valid.md"),
      makeCardMarkdown({ cardId: "attention.self", slug: "self-attention" }),
    );
    expect((await syncContentDirectory(handle.db, { contentRoot })).ok).toBe(true);

    const forbiddenKeys = ["code", "hook", "validator", "script", "command", "eval", "exec"];
    for (const key of forbiddenKeys) {
      const badFile = path.join(contentRoot, "ai-coding", `bad-${key}.md`);
      fs.writeFileSync(
        badFile,
        makeCardMarkdown({
          cardId: `bad.${key}`,
          slug: `bad-${key}`,
          fixturesYaml: [
            "fixtures:",
            "  - id: fx1",
            "    name: bad fixture",
            "    comparator_id: exact_equal",
            `    ${key}: "import os; os.system('id')"`,
          ].join("\n"),
        }),
      );

      const report = await syncContentDirectory(handle.db, { contentRoot });
      expect(report.ok, `Expected ${key} to be rejected`).toBe(false);
      expect(
        report.errors.some((e) => e.code === "EXECUTABLE_FIXTURE"),
        `Expected EXECUTABLE_FIXTURE for key '${key}', got ${JSON.stringify(report.errors)}`,
      ).toBe(true);
      fs.unlinkSync(badFile);
    }

    const rows = await handle.db.select().from(cards);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe("attention.self");
  });

  it("blocks accidental empty-directory wipe unless confirmEmptyArchive is true", async () => {
    const { contentRoot, handle } = await setupEnv();
    const cardPath = path.join(contentRoot, "ai-coding", "self-attention.md");
    fs.writeFileSync(cardPath, makeCardMarkdown({}));
    expect((await syncContentDirectory(handle.db, { contentRoot })).ok).toBe(true);

    // Wipe directory
    fs.unlinkSync(cardPath);

    const blocked = await syncContentDirectory(handle.db, { contentRoot });
    expect(blocked.ok).toBe(false);
    expect(
      blocked.errors.some((e) => e.code === "EMPTY_LIBRARY_CONFIRM_REQUIRED"),
    ).toBe(true);

    const stillActive = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    expect(stillActive.archivedAt).toBeNull();

    // Confirmed empty archive succeeds
    const confirmed = await syncContentDirectory(handle.db, {
      contentRoot,
      confirmEmptyArchive: true,
      nowIso: "2026-12-28T08:00:00.000Z",
    });
    expect(confirmed.ok).toBe(true);
    expect(confirmed.archived).toBe(1);

    const archived = (
      await handle.db.select().from(cards).where(eq(cards.id, "attention.self"))
    )[0]!;
    expect(archived.archivedAt).toBe("2026-12-28T08:00:00.000Z");
  });

});
