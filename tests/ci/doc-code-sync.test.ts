import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";
import { describe, expect, it } from "vitest";

import { auditDocCatalog } from "../../scripts/verify-doc-catalog.mjs";
import {
  auditDocCodeCoupling,
  evaluateBidirectionalDiff,
} from "../../scripts/verify-doc-code-coupling.mjs";
import { auditDocLinks } from "../../scripts/verify-doc-links.mjs";
import { auditDocTypecheck } from "../../scripts/verify-doc-typecheck.mjs";
import { auditTypeEquiv } from "../../scripts/verify-type-equiv.mjs";

const REPO_ROOT = process.cwd();

function writeFiles(root: string, files: Record<string, string>) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
}

function createMiniRepoFixture(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bagu-doc-sync-test-"));

  const docCodeMap = {
    version: 1,
    architectureDocs: ["doc/architecture.md", "doc/architecture.zh.md"],
    subsystems: [
      {
        id: "alpha",
        docs: ["doc/subsystems/alpha.md", "doc/subsystems/alpha.zh.md"],
        entrypoints: ["src/core/alpha.ts"],
        codeGlobs: [
          "src/core/alpha.ts",
          "src/app/api/ping/route.ts",
          "src/app/page.tsx",
          "src/infrastructure/db/schema.ts",
          "scripts/*.mjs",
          "scripts/*.json",
          ".github/workflows/ci.yml",
          "package.json",
        ],
        excludeGlobs: [],
      },
    ],
  };

  const typeEquivManifest = {
    version: 1,
    entries: [
      {
        doc: "doc/subsystems/alpha.md",
        symbols: ["AlphaMode"],
        source: "src/core/alpha.ts",
      },
    ],
  };

  const archEn = [
    "# Architecture",
    "",
    "English | [中文](architecture.zh.md)",
    "",
    "<!-- catalog:ui-pages -->",
    "| Route | File |",
    "| :--- | :--- |",
    "| `/` | `src/app/page.tsx` |",
    "",
    "<!-- catalog:api-routes -->",
    "| Endpoint | Methods |",
    "| :--- | :--- |",
    "| `/api/ping` | `GET, POST` |",
    "",
    "<!-- catalog:sqlite-tables -->",
    "| Table | Columns |",
    "| :--- | :--- |",
    "| `items` | `id, title` |",
    "",
    "<!-- catalog:content-pack -->",
    "| Dir | Count |",
    "| :--- | :--- |",
    "| `content/ai-coding` | `1` |",
    "| `content/leetcode` | `0` |",
    "| `content/bagu` | `0` |",
    "| `content/syntax-drills` | `0` |",
    "| `content/cheatsheets` | `1` |",
    "",
    "<!-- catalog:npm-scripts -->",
    "| Script | Role |",
    "| :--- | :--- |",
    "| `doc:sync` | Verify gates |",
    "",
  ].join("\n");

  const archZh = archEn.replace(
    "English | [中文](architecture.zh.md)",
    "[English](architecture.md) | 中文",
  );

  const alphaDocEn = [
    "# Alpha Subsystem",
    "",
    "English | [中文](alpha.zh.md)",
    "",
    "Owns `src/core/alpha.ts` and links [architecture](../architecture.md).",
    "",
    "```ts type-equiv",
    'type AlphaMode = "fast" | "strict";',
    "```",
    "",
    "```ts check",
    'import { isStrictAlpha, type AlphaMode } from "@/core/alpha";',
    'const mode: AlphaMode = "strict";',
    "const ok: boolean = isStrictAlpha(mode);",
    "void ok;",
    "```",
    "",
  ].join("\n");

  const alphaDocZh = alphaDocEn
    .replace("English | [中文](alpha.zh.md)", "[English](alpha.md) | 中文")
    .replace("[architecture](../architecture.md)", "[architecture](../architecture.zh.md)");

  writeFiles(tmp, {
    "package.json": JSON.stringify(
      { name: "mini-bagu", private: true, type: "module", scripts: { "doc:sync": "node scripts/noop.mjs" } },
      null,
      2,
    ),
    "tsconfig.json": JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "esnext",
          moduleResolution: "bundler",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          paths: { "@/*": ["./src/*"] },
        },
        include: ["src/**/*.ts", "src/**/*.tsx"],
      },
      null,
      2,
    ),
    "README.md": "# bagu\n\nEnglish | [中文](README.zh.md)\n\n**v0.1** includes 1 cards and 1 reference sheets. Run `pnpm run doc:sync`.\n",
    "README.zh.md": "# bagu\n\n[English](README.md) | 中文\n\n内置 1 张题卡和 1 份速查表。运行 `pnpm run doc:sync`。\n",
    "AGENTS.md": "# Agents\n\nSee [README](README.md).\n",
    "scripts/noop.mjs": "// noop\n",
    "scripts/doc-code-map.json": JSON.stringify(docCodeMap, null, 2),
    "scripts/type-equiv.manifest.json": JSON.stringify(typeEquivManifest, null, 2),
    ".github/workflows/ci.yml": "name: CI\non: [push]\n",
    "src/core/alpha.ts": [
      "// @see doc/subsystems/alpha.md",
      'export type AlphaMode = "fast" | "strict";',
      "export function isStrictAlpha(mode: AlphaMode): boolean {",
      '  return mode === "strict";',
      "}",
      "",
    ].join("\n"),
    "src/app/page.tsx": "export default function Page() { return null; }\n",
    "src/app/api/ping/route.ts": "export const { GET, POST } = { GET: () => {}, POST: () => {} };\n",
    "src/infrastructure/db/schema.ts": [
      "const text = (n: string) => n;",
      "const sqliteTable = (name: string, cols: Record<string, unknown>) => ({ name, cols });",
      'export const items = sqliteTable("items", { id: text("id"), title: text("title") });',
      "",
    ].join("\n"),
    "content/ai-coding/one.md": "# One\n",
    "content/cheatsheets/ref.md": "# Ref\n",
    "doc/architecture.md": archEn,
    "doc/architecture.zh.md": archZh,
    "doc/ADR/README.md": "# ADRs\n\n- [ADR-0001](0001-init.md)\n",
    "doc/ADR/0001-init.md": "# ADR-0001\n",
    "doc/subsystems/README.md": "# Subsystems\n\n- [alpha.md](alpha.md)\n",
    "doc/subsystems/alpha.md": alphaDocEn,
    "doc/subsystems/alpha.zh.md": alphaDocZh,
  });

  for (const dir of ["content/leetcode", "content/bagu", "content/syntax-drills"]) {
    fs.mkdirSync(path.join(tmp, dir), { recursive: true });
  }

  // Symlink node_modules from workspace so native tsc resolves types cleanly without copying
  fs.symlinkSync(
    path.join(REPO_ROOT, "node_modules"),
    path.join(tmp, "node_modules"),
    "dir",
  );

  const stampRes = auditDocCodeCoupling(tmp, { writeMode: true });
  expect(stampRes.errors).toEqual([]);
  expect(stampRes.written).toBe(true);
  return tmp;
}

describe("Bidirectional Doc-Code Sync CI Gates", () => {
  it("passes all gates and workflow invariants against the live repository", () => {
    expect(auditTypeEquiv(REPO_ROOT).errors).toEqual([]);
    expect(auditDocCatalog(REPO_ROOT).errors).toEqual([]);
    expect(auditDocLinks(REPO_ROOT).errors).toEqual([]);
    expect(auditDocTypecheck(REPO_ROOT).errors).toEqual([]);
    expect(auditDocCodeCoupling(REPO_ROOT).errors).toEqual([]);

    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    for (const wfRel of [
      ".github/workflows/doc-code-sync.yml",
      ".github/workflows/ci.yml",
      ".github/workflows/docs-i18n.yml",
    ]) {
      const wf = YAML.parse(fs.readFileSync(path.join(REPO_ROOT, wfRel), "utf8"));
      expect(wf.permissions?.contents).toBe("read");
      expect(wf.concurrency?.["cancel-in-progress"]).toBe(true);
      for (const job of Object.values<Record<string, unknown>>(wf.jobs ?? {})) {
        const steps = (job.steps as Array<Record<string, unknown>>) ?? [];
        for (const step of steps) {
          if (typeof step.uses === "string" && step.uses.startsWith("actions/checkout@")) {
            expect((step.with as Record<string, unknown>)?.["persist-credentials"]).toBe(false);
          }
          if (typeof step.run === "string") {
            for (const m of step.run.matchAll(/\bpnpm\s+(?:run\s+)?([a-z][a-z0-9:-]*)\b/g)) {
              const cmd = m[1]!;
              if (!["install", "exec"].includes(cmd)) {
                expect(pkg.scripts).toHaveProperty(cmd);
              }
            }
          }
        }
      }
    }
  });

  it("rejects contract drift in both Code -> Doc and Doc -> Code directions", () => {
    const tmp = createMiniRepoFixture();
    try {
      expect(auditTypeEquiv(tmp).errors).toEqual([]);

      // 1. Code changed without updating ts type-equiv doc block
      fs.writeFileSync(
        path.join(tmp, "src/core/alpha.ts"),
        '// @see doc/subsystems/alpha.md\nexport type AlphaMode = "fast" | "strict" | "turbo";\nexport function isStrictAlpha(mode: AlphaMode): boolean { return mode === "strict"; }\n',
        "utf8",
      );
      const codeDrift = auditTypeEquiv(tmp);
      expect(codeDrift.errors.some((e) => e.includes("DRIFT doc/subsystems/alpha.md"))).toBe(true);

      // Restore code, then mutate Doc without updating TypeScript source
      fs.writeFileSync(
        path.join(tmp, "src/core/alpha.ts"),
        '// @see doc/subsystems/alpha.md\nexport type AlphaMode = "fast" | "strict";\nexport function isStrictAlpha(mode: AlphaMode): boolean { return mode === "strict"; }\n',
        "utf8",
      );
      const origDoc = fs.readFileSync(path.join(tmp, "doc/subsystems/alpha.md"), "utf8");
      fs.writeFileSync(
        path.join(tmp, "doc/subsystems/alpha.md"),
        origDoc.replace('"fast" | "strict"', '"fast" | "documented_only"'),
        "utf8",
      );
      const docDrift = auditTypeEquiv(tmp);
      expect(docDrift.errors.some((e) => e.includes("DRIFT") || e.includes("drifted"))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("rejects catalog drift across API routes, SQLite columns, scripts, and unowned files in both directions", () => {
    const tmp = createMiniRepoFixture();
    try {
      expect(auditDocCatalog(tmp).errors).toEqual([]);

      // Code -> Doc: add DELETE method and new SQLite column and unowned file without updating docs
      fs.writeFileSync(
        path.join(tmp, "src/app/api/ping/route.ts"),
        "export async function GET() {}\nexport async function POST() {}\nexport async function DELETE() {}\n",
      );
      fs.writeFileSync(
        path.join(tmp, "src/infrastructure/db/schema.ts"),
        'const text = (n: string) => n;\nconst sqliteTable = (name: string, cols: Record<string, unknown>) => ({ name, cols });\nexport const items = sqliteTable("items", { id: text("id"), title: text("title"), extra: text("extra_col") });\n',
      );
      fs.writeFileSync(path.join(tmp, "src/core/unowned.ts"), "export const x = 1;\n");

      const codeToDoc = auditDocCatalog(tmp);
      expect(codeToDoc.errors.some((e) => e.includes("/api/ping") && e.includes("DELETE"))).toBe(true);
      expect(codeToDoc.errors.some((e) => e.includes("extra_col"))).toBe(true);
      expect(codeToDoc.errors.some((e) => e.includes("src/core/unowned.ts"))).toBe(true);

      // Doc -> Code: document a phantom route in doc/architecture.md that does not exist in code
      fs.unlinkSync(path.join(tmp, "src/core/unowned.ts"));
      const arch = fs.readFileSync(path.join(tmp, "doc/architecture.md"), "utf8");
      fs.writeFileSync(
        path.join(tmp, "doc/architecture.md"),
        arch.replace("| `/api/ping` | `GET, POST` |", "| `/api/ping` | `GET, POST` |\n| `/api/phantom` | `POST` |"),
      );
      const docToCode = auditDocCatalog(tmp);
      expect(docToCode.errors.some((e) => e.includes("/api/phantom") && e.includes("does not exist in code"))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("rejects broken Doc -> Code links/paths, Code -> Doc refs, missing @see tags, and invalid ts check blocks", () => {
    const tmp = createMiniRepoFixture();
    try {
      expect(auditDocLinks(tmp).errors).toEqual([]);
      expect(auditDocTypecheck(tmp).errors).toEqual([]);

      // Remove @see tag and add broken doc reference in code + broken link & line ref in doc + broken ts check call
      fs.writeFileSync(
        path.join(tmp, "src/core/alpha.ts"),
        '// broken ref doc/subsystems/missing.md\nexport type AlphaMode = "fast" | "strict";\nexport function isStrictAlpha(mode: AlphaMode): boolean { return mode === "strict"; }\n',
      );
      const docPath = path.join(tmp, "doc/subsystems/alpha.md");
      const origDoc = fs.readFileSync(docPath, "utf8");
      fs.writeFileSync(
        docPath,
        origDoc
          .replace("[architecture](../architecture.md)", "[line](../architecture.md#L10) and `src/core/ghost.ts`")
          .replace("isStrictAlpha(mode)", "nonExistentApi(mode)"),
      );

      const linkRes = auditDocLinks(tmp);
      expect(linkRes.errors.some((e) => e.includes("missing required Code -> Doc ownership tag"))).toBe(true);
      expect(linkRes.errors.some((e) => e.includes("doc/subsystems/missing.md"))).toBe(true);
      expect(linkRes.errors.some((e) => e.includes("brittle line-number reference"))).toBe(true);
      expect(linkRes.errors.some((e) => e.includes("src/core/ghost.ts"))).toBe(true);

      const tcRes = auditDocTypecheck(tmp);
      expect(tcRes.errors.some((e) => e.includes("doc/subsystems/alpha.md:") && e.includes("nonExistentApi"))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("enforces bidirectional co-change coupling in both working-tree hash ledger and Git diff range", () => {
    const tmp = createMiniRepoFixture();
    try {
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: tmp, encoding: "utf8" });

      git("init", "-q");
      git("config", "user.email", "ci@example.com");
      git("config", "user.name", "CI Bot");
      git("add", ".");
      git("commit", "-q", "-m", "baseline");
      const baseSha = git("rev-parse", "HEAD").trim();

      // 1. Code changed without doc update -> fails tree hash check AND git diff check
      fs.appendFileSync(path.join(tmp, "src/core/alpha.ts"), "\n// internal behavioral edit\n");
      const treeCodeOnly = auditDocCodeCoupling(tmp);
      expect(treeCodeOnly.errors.some((e) => e.includes("[alpha] Code changed"))).toBe(true);

      // Even if author stamps ledger without editing docs, --diff STILL rejects the unilateral code commit!
      auditDocCodeCoupling(tmp, { writeMode: true });
      git("add", ".");
      git("commit", "-q", "-m", "code change forgetting docs");
      const headCodeOnly = git("rev-parse", "HEAD").trim();
      const diffCodeOnly = auditDocCodeCoupling(tmp, { diffRange: [baseSha, headCodeOnly] });
      expect(diffCodeOnly.errors.some((e) => e.includes("[alpha] Code changed"))).toBe(true);

      // 2. Doc changed without code update -> fails tree hash check AND git diff check
      git("reset", "--hard", baseSha);
      fs.appendFileSync(path.join(tmp, "doc/subsystems/alpha.md"), "\nExtra undocumented rule.\n");
      const treeDocOnly = auditDocCodeCoupling(tmp);
      expect(treeDocOnly.errors.some((e) => e.includes("[alpha] Documentation changed"))).toBe(true);

      auditDocCodeCoupling(tmp, { writeMode: true });
      git("add", ".");
      git("commit", "-q", "-m", "doc change forgetting code");
      const headDocOnly = git("rev-parse", "HEAD").trim();
      const diffDocOnly = auditDocCodeCoupling(tmp, { diffRange: [baseSha, headDocOnly] });
      expect(diffDocOnly.errors.some((e) => e.includes("[alpha] Documentation changed"))).toBe(true);

      // 3. Both paired code and paired docs updated + stamped -> passes both tree and --diff!
      git("reset", "--hard", baseSha);
      fs.appendFileSync(path.join(tmp, "src/core/alpha.ts"), "\n// synced feature\n");
      fs.appendFileSync(path.join(tmp, "doc/subsystems/alpha.md"), "\nSynced feature note.\n");
      fs.appendFileSync(path.join(tmp, "doc/subsystems/alpha.zh.md"), "\n同步特性说明。\n");
      auditDocCodeCoupling(tmp, { writeMode: true });
      git("add", ".");
      git("commit", "-q", "-m", "paired code and doc update");
      const headPaired = git("rev-parse", "HEAD").trim();
      expect(auditDocCodeCoupling(tmp, { diffRange: [baseSha, headPaired] }).errors).toEqual([]);

      // 4. Explicit justified Doc-Sync-Ack passes --diff with notice, while placeholder TODO is rejected
      const docMap = JSON.parse(fs.readFileSync(path.join(tmp, "scripts/doc-code-map.json"), "utf8"));
      const rejectedPlaceholder = evaluateBidirectionalDiff({
        docMap,
        changedFiles: ["src/core/alpha.ts"],
        ackText: "Doc-Sync-Ack: alpha -- TODO",
      });
      expect(rejectedPlaceholder.errors.length).toBe(1);

      const acceptedAck = evaluateBidirectionalDiff({
        docMap,
        changedFiles: ["src/core/alpha.ts"],
        ackText: "Doc-Sync-Ack: alpha -- private variable rename with zero behavior change",
      });
      expect(acceptedAck.errors).toEqual([]);
      expect(acceptedAck.notices.length).toBe(1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
