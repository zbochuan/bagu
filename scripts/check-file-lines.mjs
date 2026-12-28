import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";

const limit = 500;
const generatedLocks = new Set(["pnpm-lock.yaml", "runner/uv.lock"]);
const files = execFileSync("git", [
  "ls-files", "--cached", "--others", "--exclude-standard", "-z",
], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0");

let checked = 0;
for (const file of files) {
  if (!file || generatedLocks.has(file)) continue;
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) continue;
  const bytes = readFileSync(file);
  if (bytes.includes(0)) continue;
  checked++;
  const content = bytes.toString("utf8");
  const lines = content.split(/\r\n|[\n\r]/).length - Number(!content || /[\r\n]$/.test(content));
  if (lines > limit) {
    console.error(`${file} has ${lines} lines (maximum ${limit}). Split it into smaller files.`);
    process.exitCode = 1;
  }
}
console.log(`Checked ${checked} text files against the ${limit}-line limit.`);
