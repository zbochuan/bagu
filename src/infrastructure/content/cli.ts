import path from "node:path";
import { createInitializedDb } from "../db/client";
import { syncContentDirectory } from "./sync";

interface CliArgs {
  contentRoot: string;
  dbPath?: string;
  confirmEmptyArchive: boolean;
  json: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  let contentRoot = path.join(process.cwd(), "content");
  let dbPath: string | undefined;
  let confirmEmptyArchive = false;
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--content-dir" && argv[i + 1]) {
      contentRoot = path.resolve(argv[i + 1]!);
      i += 1;
    } else if (arg === "--db" && argv[i + 1]) {
      dbPath = argv[i + 1]!;
      i += 1;
    } else if (arg === "--confirm-empty-archive") {
      confirmEmptyArchive = true;
    } else if (arg === "--json") {
      json = true;
    }
  }

  return { contentRoot, dbPath, confirmEmptyArchive, json };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const handle = await createInitializedDb(args.dbPath);

  try {
    const report = await syncContentDirectory(handle.db, {
      contentRoot: args.contentRoot,
      confirmEmptyArchive: args.confirmEmptyArchive,
    });

    if (args.json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.ok) {
      console.log(
        `[sync-content] OK | added=${report.added} updated=${report.updated} moved=${report.moved} restored=${report.restored} archived=${report.archived} unchanged=${report.unchanged} flagged=${report.compatibilityFlagged}`,
      );
      if (report.manifestHash) {
        console.log(`[sync-content] manifest=${report.manifestHash.slice(0, 16)}`);
      }
    } else {
      console.error(`[sync-content] FAILED with ${report.errors.length} error(s):`);
      for (const err of report.errors) {
        const idTag = err.cardId ? ` (${err.cardId})` : "";
        console.error(`  - [${err.code}] ${err.path}${idTag}: ${err.message}`);
      }
    }

    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    handle.close();
  }
}

void main().catch((err) => {
  console.error(
    `[sync-content] Fatal error: ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exitCode = 1;
});
