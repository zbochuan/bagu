#!/usr/bin/env node
/**
 * Bidirectional Code <-> Documentation Catalog & Ownership Gate.
 *
 * Enforces exact 1:1 bijection between the live codebase and bilingual docs:
 *   1. Next.js API routes + HTTP methods (`src/app/api/**\/route.ts`) <-> `doc/architecture*.md`
 *   2. Next.js UI pages (`src/app/**\/page.tsx`) <-> `doc/architecture*.md`
 *   3. Drizzle SQLite tables + SQL columns (`src/infrastructure/db/schema.ts`) <-> `doc/architecture*.md`
 *   4. `package.json` npm scripts <-> `doc/architecture*.md` + all `pnpm` doc references
 *   5. `content/` card & cheatsheet counts <-> `doc/architecture*.md` + `README*.md`
 *   6. `doc/ADR/README.md` <-> `doc/ADR/[0-9]*.md` & `doc/subsystems/README.md` <-> `doc/subsystems/*.md`
 *   7. 100% file ownership coverage across governed code in `scripts/doc-code-map.json`
 *
 * @see doc/subsystems/ci-and-governance.md
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractCatalogTable,
  matchesAnyGlob,
  scanMarkdownOutsideFences,
  walkRepoFiles,
} from "./doc-sync-shared.mjs";
import { scanDrizzleSqliteTables, scanExportedHttpMethods } from "./ts-source-scan.mjs";

const GOVERNED_CODE_GLOBS = [
  "src/**/*.ts",
  "src/**/*.tsx",
  "src/**/*.css",
  "runner/*.py",
  "runner/pyproject.toml",
  "scripts/*.mjs",
  "scripts/*.json",
  ".github/workflows/*.yml",
  ".github/actions/**/action.yml",
  "eslint.config.mjs",
  "playwright.config.ts",
  "package.json",
  "next.config.ts",
];
const GOVERNED_CODE_EXCLUDES = ["runner/test_*.py"];

function unbacktick(cell) {
  return cell.trim().replace(/^`/, "").replace(/`$/, "").trim();
}

export function extractRouteHttpMethods(fileAbs) {
  return scanExportedHttpMethods(fs.readFileSync(fileAbs, "utf8"));
}

export function extractSqliteTables(schemaAbs) {
  return scanDrizzleSqliteTables(fs.readFileSync(schemaAbs, "utf8"));
}

function compareMapBijection(label, actualMap, docMap, errors) {
  for (const [key, actualVal] of actualMap.entries()) {
    if (!docMap.has(key)) {
      errors.push(`${label}: code defines "${key}" (${actualVal}), missing from documentation table`);
    } else if (docMap.get(key) !== actualVal) {
      errors.push(
        `${label}: "${key}" drifted — code has "${actualVal}", documentation has "${docMap.get(key)}"`,
      );
    }
  }
  for (const [key, docVal] of docMap.entries()) {
    if (!actualMap.has(key)) {
      errors.push(
        `${label}: documentation lists "${key}" (${docVal}), which does not exist in code`,
      );
    }
  }
}

function verifyArchitectureCatalogs(rootDir, docRel, actual, errors) {
  const abs = path.join(rootDir, docRel);
  if (!fs.existsSync(abs)) {
    errors.push(`${docRel}: missing architecture reference document`);
    return;
  }
  const md = fs.readFileSync(abs, "utf8");

  // 1. API Routes
  const apiTable = extractCatalogTable(md, "api-routes");
  if (!apiTable) {
    errors.push(`${docRel}: missing <!-- catalog:api-routes --> table`);
  } else {
    const docRoutes = new Map();
    for (const row of apiTable.rows) {
      const route = unbacktick(row[0] ?? "");
      const methods = unbacktick(row[1] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .sort()
        .join(", ");
      if (docRoutes.has(route)) errors.push(`${docRel}: duplicate API route "${route}"`);
      docRoutes.set(route, methods);
    }
    compareMapBijection(`${docRel} [api-routes]`, actual.apiRoutes, docRoutes, errors);
  }

  // 2. UI Pages
  const pageTable = extractCatalogTable(md, "ui-pages");
  if (!pageTable) {
    errors.push(`${docRel}: missing <!-- catalog:ui-pages --> table`);
  } else {
    const docPages = new Map();
    for (const row of pageTable.rows) {
      const route = unbacktick(row[0] ?? "");
      const file = unbacktick(row[1] ?? "");
      if (docPages.has(route)) errors.push(`${docRel}: duplicate UI page "${route}"`);
      docPages.set(route, file);
    }
    compareMapBijection(`${docRel} [ui-pages]`, actual.uiPages, docPages, errors);
  }

  // 3. SQLite Schema Tables + Columns
  const dbTable = extractCatalogTable(md, "sqlite-tables");
  if (!dbTable) {
    errors.push(`${docRel}: missing <!-- catalog:sqlite-tables --> table`);
  } else {
    const docTables = new Map();
    for (const row of dbTable.rows) {
      const tableName = unbacktick(row[0] ?? "");
      const cols = (row[1] ?? "")
        .replace(/`/g, "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .join(", ");
      if (docTables.has(tableName)) errors.push(`${docRel}: duplicate SQLite table "${tableName}"`);
      docTables.set(tableName, cols);
    }
    compareMapBijection(`${docRel} [sqlite-tables]`, actual.sqliteTables, docTables, errors);
  }

  // 4. Package Scripts
  const scriptsTable = extractCatalogTable(md, "npm-scripts");
  if (!scriptsTable) {
    errors.push(`${docRel}: missing <!-- catalog:npm-scripts --> table`);
  } else {
    const docScripts = new Map();
    for (const row of scriptsTable.rows) {
      const name = unbacktick(row[0] ?? "");
      if (docScripts.has(name)) errors.push(`${docRel}: duplicate script "${name}"`);
      docScripts.set(name, "present");
    }
    compareMapBijection(`${docRel} [npm-scripts]`, actual.npmScripts, docScripts, errors);
  }

  // 5. Content Pack Inventory
  const contentTable = extractCatalogTable(md, "content-pack");
  if (!contentTable) {
    errors.push(`${docRel}: missing <!-- catalog:content-pack --> table`);
  } else {
    const docContent = new Map();
    for (const row of contentTable.rows) {
      const dir = unbacktick(row[0] ?? "");
      const count = unbacktick(row[1] ?? "");
      docContent.set(dir, count);
    }
    compareMapBijection(`${docRel} [content-pack]`, actual.contentCounts, docContent, errors);
  }
}

function verifyIndexBijection(rootDir, indexRel, discoveredFiles, label, errors) {
  const indexAbs = path.join(rootDir, indexRel);
  if (!fs.existsSync(indexAbs)) {
    errors.push(`${indexRel}: missing ${label} index`);
    return;
  }
  const md = fs.readFileSync(indexAbs, "utf8");
  const { proseLines } = scanMarkdownOutsideFences(md);
  const linked = new Set();
  for (const { text } of proseLines) {
    for (const m of text.matchAll(/\[[^\]]+\]\((?:\.\/)?([A-Za-z0-9._-]+\.md)(?:#[^)]*)?\)/g)) {
      const target = m[1];
      if (target !== "README.md" && !target.endsWith(".zh.md")) linked.add(target);
    }
  }
  const expectedSet = new Set(discoveredFiles);
  for (const file of discoveredFiles) {
    if (!linked.has(file)) {
      errors.push(`${indexRel}: missing link to ${label} file "${file}"`);
    }
  }
  for (const file of linked) {
    if (!expectedSet.has(file)) {
      errors.push(`${indexRel}: stale link to non-existent ${label} file "${file}"`);
    }
  }
}

export function auditDocCatalog(rootDir = process.cwd()) {
  const errors = [];
  const repoFiles = walkRepoFiles(rootDir).sort();

  // Discover live API routes
  const apiRoutes = new Map();
  for (const rel of repoFiles.filter((f) => f.startsWith("src/app/api/") && f.endsWith("/route.ts"))) {
    const routePath = `/${rel.slice("src/app/".length, -"/route.ts".length)}`;
    const methods = extractRouteHttpMethods(path.join(rootDir, rel));
    if (methods.length === 0) {
      errors.push(`${rel}: route handler exports no HTTP methods`);
    }
    apiRoutes.set(routePath, methods.join(", "));
  }

  // Discover live UI pages
  const uiPages = new Map();
  for (const rel of repoFiles.filter((f) => f.startsWith("src/app/") && f.endsWith("/page.tsx") || f === "src/app/page.tsx")) {
    const routePath =
      rel === "src/app/page.tsx" ? "/" : `/${rel.slice("src/app/".length, -"/page.tsx".length)}`;
    uiPages.set(routePath, rel);
  }

  // Discover live SQLite tables & columns
  const schemaAbs = path.join(rootDir, "src/infrastructure/db/schema.ts");
  const sqliteTables = new Map();
  if (!fs.existsSync(schemaAbs)) {
    errors.push("src/infrastructure/db/schema.ts: missing Drizzle schema");
  } else {
    for (const [table, cols] of extractSqliteTables(schemaAbs).entries()) {
      sqliteTables.set(table, cols.join(", "));
    }
  }

  // Discover package.json scripts
  const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const scriptNames = Object.keys(pkgJson.scripts ?? {}).sort();
  const npmScripts = new Map(scriptNames.map((s) => [s, "present"]));

  // Discover content pack counts
  const contentDirs = ["content/ai-coding", "content/leetcode", "content/bagu", "content/syntax-drills", "content/cheatsheets"];
  const contentCounts = new Map();
  let totalCards = 0;
  for (const dir of contentDirs) {
    const count = repoFiles.filter((f) => f.startsWith(`${dir}/`) && f.endsWith(".md")).length;
    contentCounts.set(dir, String(count));
    if (dir !== "content/cheatsheets") totalCards += count;
  }
  const cheatsheetCount = Number(contentCounts.get("content/cheatsheets") ?? 0);

  const actual = { apiRoutes, uiPages, sqliteTables, npmScripts, contentCounts };
  verifyArchitectureCatalogs(rootDir, "doc/architecture.md", actual, errors);
  verifyArchitectureCatalogs(rootDir, "doc/architecture.zh.md", actual, errors);

  // Verify README summary card/cheatsheet counts stay aligned with content/
  for (const [readmeRel, pattern] of [
    ["README.md", new RegExp(`includes\\s+${totalCards}\\s+cards\\s+and\\s+${cheatsheetCount}\\s+reference\\s+sheets`)],
    ["README.zh.md", new RegExp(`内置\\s+${totalCards}\\s+张题卡和\\s+${cheatsheetCount}\\s+份速查表`)],
  ]) {
    const abs = path.join(rootDir, readmeRel);
    if (fs.existsSync(abs) && !pattern.test(fs.readFileSync(abs, "utf8"))) {
      errors.push(
        `${readmeRel}: card/cheatsheet count drifted from content/ (expected ${totalCards} cards and ${cheatsheetCount} cheatsheets)`,
      );
    }
  }

  // Verify every `pnpm run <script>` or custom `pnpm <script>` cited in docs exists in package.json
  const builtinPnpm = new Set(["install", "add", "remove", "exec", "dlx", "run", "store", "init"]);
  for (const docRel of repoFiles.filter((f) => matchesAnyGlob(f, ["README.md", "README.zh.md", "doc/**/*.md"]))) {
    const text = fs.readFileSync(path.join(rootDir, docRel), "utf8");
    for (const m of text.matchAll(/\bpnpm\s+(?:run\s+)?([a-z][a-z0-9:-]*)\b/g)) {
      const cmd = m[1];
      if (builtinPnpm.has(cmd) || /^v\d+$/.test(cmd)) continue;
      if (!npmScripts.has(cmd)) {
        errors.push(`${docRel}: references \`pnpm ${cmd}\`, which is not defined in package.json scripts`);
      }
    }
  }

  // Index bijections: ADR & Subsystems
  const adrFiles = repoFiles
    .filter((f) => /^doc\/ADR\/\d{4}-[^/]+\.md$/.test(f) && !f.endsWith(".zh.md"))
    .map((f) => path.posix.basename(f));
  verifyIndexBijection(rootDir, "doc/ADR/README.md", adrFiles, "ADR", errors);

  const subsystemFiles = repoFiles
    .filter(
      (f) =>
        /^doc\/subsystems\/[^/]+\.md$/.test(f) &&
        !f.endsWith(".zh.md") &&
        path.posix.basename(f) !== "README.md",
    )
    .map((f) => path.posix.basename(f));
  verifyIndexBijection(rootDir, "doc/subsystems/README.md", subsystemFiles, "subsystem", errors);

  // 100% Governed Code Ownership in scripts/doc-code-map.json
  const mapAbs = path.join(rootDir, "scripts/doc-code-map.json");
  if (!fs.existsSync(mapAbs)) {
    errors.push("scripts/doc-code-map.json: missing subsystem code-doc ownership map");
  } else {
    const docMap = JSON.parse(fs.readFileSync(mapAbs, "utf8"));
    const governedFiles = repoFiles.filter(
      (f) =>
        matchesAnyGlob(f, GOVERNED_CODE_GLOBS) && !matchesAnyGlob(f, GOVERNED_CODE_EXCLUDES),
    );
    const ownedFiles = new Set();

    for (const sub of docMap.subsystems ?? []) {
      for (const docPath of sub.docs ?? []) {
        if (!fs.existsSync(path.join(rootDir, docPath))) {
          errors.push(`scripts/doc-code-map.json [${sub.id}]: missing doc "${docPath}"`);
        }
      }
      for (const glob of sub.codeGlobs ?? []) {
        const matched = governedFiles.filter(
          (f) => matchesAnyGlob(f, [glob]) && !matchesAnyGlob(f, sub.excludeGlobs ?? []),
        );
        if (matched.length === 0) {
          errors.push(
            `scripts/doc-code-map.json [${sub.id}]: codeGlob "${glob}" matched 0 governed files (stale glob)`,
          );
        }
        for (const f of matched) ownedFiles.add(f);
      }
    }

    for (const f of governedFiles) {
      if (!ownedFiles.has(f)) {
        errors.push(
          `${f}: unowned governed source file — assign it to a subsystem in scripts/doc-code-map.json and document it`,
        );
      }
    }
  }

  return {
    apiRoutes: apiRoutes.size,
    uiPages: uiPages.size,
    sqliteTables: sqliteTables.size,
    npmScripts: npmScripts.size,
    subsystems: subsystemFiles.length,
    errors,
  };
}

function main() {
  const res = auditDocCatalog(process.cwd());
  if (res.errors.length > 0) {
    console.error("verify-doc-catalog: code <-> documentation catalog drift detected:");
    for (const err of res.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `verify-doc-catalog: ${res.apiRoutes} API routes, ${res.uiPages} UI pages, ${res.sqliteTables} SQLite tables, ${res.npmScripts} scripts, and ${res.subsystems} subsystems match 1:1.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
