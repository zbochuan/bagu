import { createInitializedDb } from "../src/infrastructure/db/client";
import { syncContentDirectory } from "../src/infrastructure/content";
import { createAppContainer } from "../src/application/container";
import path from "node:path";

const file = process.env.BAGU_DB_PATH;
if (!file || path.dirname(file) !== path.resolve(".next") || !/^e2e-[a-f0-9-]+\.db$/.test(path.basename(file))) {
  throw new Error("Expected an isolated Playwright database");
}
const dbHandle = await createInitializedDb(file);
try {
  const report = await syncContentDirectory(dbHandle.db);
  if (!report.ok) throw new Error(JSON.stringify(report.errors));
  const { app } = await createAppContainer({ dbHandle });
  await app.updateSettings({ vimEnabled: false });
} finally {
  dbHandle.close();
}
