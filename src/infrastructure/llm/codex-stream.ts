import { performance } from "node:perf_hooks";
import { cliEvents, instructions, promptText, startCli } from "./cli";
import type { ChatMessage } from "./types";

export async function codexStream(dir: string, messages: ChatMessage[], model: string,
  signal: AbortSignal, onText: (delta: string) => void,
  onReady?: (startupMs: number, threadMs: number) => void) {
  const start = performance.now();
  const child = startCli("chatgpt", [
    "app-server", "--forced-login-method", "chatgpt", "--log-dir", dir,
    "-c", 'sandbox_mode="read-only"', "-c", 'approval_policy="never"', "-c", 'model_provider="openai"',
    "-c", "mcp_servers={}", "-c", "web_search=\"disabled\"", "-c", "project_doc_max_bytes=0",
    ...["hooks", "apps", "plugins", "shell_tool", "unified_exec", "memories", "image_generation",
      "view_image", "multi_agent"].flatMap(name => ["--disable", name]),
  ], dir, signal);
  const send = (method: string, id?: number, params?: object) =>
    child.stdin.write(JSON.stringify({ method, id, params }) + "\n");
  send("initialize", 1, {
    clientInfo: { name: "bagu", version: "0.1.0" }, capabilities: { experimentalApi: true },
  });
  let ready = start;
  let threadId: string | undefined;
  let text = "";
  let completed = "";
  for await (const { id, method, params, result, error } of cliEvents(child)) {
    if (error || (method && id != null)) throw new Error("Unexpected Codex response");
    if (id === 1) {
      ready = performance.now();
      send("initialized");
      send("thread/start", 2, {
        ephemeral: true, isolatedDynamicTools: true, dynamicTools: [], environments: [], selectedCapabilityRoots: [],
        approvalPolicy: "never", sandbox: "read-only", modelProvider: "openai",
        developerInstructions: "Only produce the requested interview response.",
        baseInstructions: instructions, model: model === "default" ? undefined : model,
      });
    } else if (id === 2) {
      threadId = result.thread.id;
      onReady?.(ready - start, performance.now() - ready);
      send("turn/start", 3, {
        threadId, effort: "low", input: [{ type: "text", text: promptText(messages) }],
      });
    } else if (threadId && params?.threadId === threadId) {
      if (method === "item/agentMessage/delta" && typeof params.delta === "string") {
        text += params.delta;
        onText(params.delta);
      } else if (method === "item/completed" && params.item?.type === "agentMessage") {
        completed = params.item.text;
      } else if (method === "turn/completed") {
        const answer = (completed || text).trim();
        if (params.turn.status !== "completed" || !answer) break;
        return answer;
      }
    }
  }
  throw new Error("Codex stream interrupted");
}
