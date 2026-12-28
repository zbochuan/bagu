import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliEvents, instructions, promptText, startCli } from "./cli";
import { subscriptionStatus } from "./subscription-login";
import type { ChatMessage } from "./types";

export async function askClaude(messages: ChatMessage[], model: string, signal?: AbortSignal,
  outputSchema?: object, onText?: (delta: string) => void) {
  if (await subscriptionStatus("claude") !== "connected") throw new Error("Claude Code sign-in required");
  const dir = await mkdtemp(join(tmpdir(), "bagu-claude-"));
  try {
    const args = [
      "--print", "--safe-mode", "--restricted", "--tools", "", "--strict-mcp-config",
      "--disable-slash-commands", "--no-session-persistence", "--system-prompt", instructions,
      "--output-format", "stream-json", "--verbose",
    ];
    if (outputSchema) args.push("--json-schema", JSON.stringify(outputSchema));
    else args.push("--include-partial-messages", "--effort", "low");
    if (model !== "default") args.push("--model", model);
    const child = startCli("claude", args, dir, signal);
    child.stdin.end(promptText(messages));
    for await (const event of cliEvents(child)) {
      if (!outputSchema && event.type === "stream_event" && event.event?.type === "content_block_delta") {
        const delta = event.event.delta;
        if (delta?.type === "text_delta" && typeof delta.text === "string") onText?.(delta.text);
      }
      if (event.type === "result") {
        if (event.is_error || event.subtype !== "success") break;
        const result = outputSchema && event.structured_output
          ? JSON.stringify(event.structured_output) : event.result;
        if (typeof result === "string" && result.trim()) return result.trim();
        break;
      }
    }
    throw new Error("Claude Code response incomplete");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
