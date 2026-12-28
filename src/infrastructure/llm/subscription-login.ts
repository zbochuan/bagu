import { createInterface } from "node:readline";
import type { Connection, Subscription } from "@/core/subscriptions";
import { invoke, startCli } from "./cli";

export async function subscriptionStatus(kind: Subscription): Promise<Connection["status"]> {
  try {
    if (kind === "claude") {
      const { stdout } = await invoke(kind, ["--restricted", "auth", "status", "--json"], 6000);
      const account = JSON.parse(stdout);
      if (!account.loggedIn) return "signed_out";
      return account.apiProvider === "firstParty" && ["claude.ai", "oauth_token"].includes(account.authMethod)
        ? "connected" : "api_key";
    }
    const { stdout, stderr } = await invoke(kind, ["login", "status"], 6000);
    const status = stdout + stderr;
    if (/logged in (using|with) chatgpt/i.test(status)) return "connected";
    return /api key/i.test(status) ? "api_key" : "signed_out";
  } catch (error) {
    return error instanceof Error && error.message === "missing" ? "missing" : "signed_out";
  }
}

// Only pass through an official browser authorization URL, never the CLI output or callback.
function authorizationUrl(kind: Subscription, line: string) {
  const match = line.match(/https:\/\/[^\s\x1b]+/);
  if (!match || !URL.canParse(match[0])) return;
  const url = new URL(match[0]);
  const origins = kind === "chatgpt" ? ["https://auth.openai.com", "https://chatgpt.com"]
    : ["https://claude.ai", "https://platform.claude.com", "https://console.anthropic.com"];
  if (origins.includes(url.origin) && !url.username && !url.password && !url.hash &&
      url.searchParams.getAll("code").every(value => kind === "claude" && value === "true") &&
      !["access_token", "refresh_token", "id_token", "code_verifier"].some(key => url.searchParams.has(key)) &&
      url.searchParams.has("client_id") && url.searchParams.has("state")) return url.href;
}

const pending = new Map<Subscription, Promise<Connection>>();

export async function connection(kind: Subscription): Promise<Connection> {
  if (pending.has(kind)) return { status: "pending" };
  return { status: await subscriptionStatus(kind) };
}

export async function beginLogin(kind: Subscription): Promise<Connection> {
  const status = await subscriptionStatus(kind);
  if (status !== "signed_out") return { status };
  const existing = pending.get(kind);
  if (existing) return existing;
  const login = new Promise<Connection>((resolve) => {
    const child = startCli(kind, kind === "claude" ? ["--restricted", "auth", "login", "--claudeai"] : ["login"]);
    child.stdin.end();
    const timer = setTimeout(() => resolve({ status: "pending" }), 4000);
    for (const input of [child.stdout, child.stderr]) {
      createInterface({ input }).on("line", line => {
        const url = authorizationUrl(kind, line);
        if (url && pending.get(kind) === login) {
          clearTimeout(timer);
          const result: Connection = { status: "pending", url };
          // A slow CLI may print its link after the initial POST returned.
          pending.set(kind, Promise.resolve(result));
          resolve(result);
        }
      });
    }
    child.once("close", async () => {
      clearTimeout(timer);
      pending.delete(kind);
      resolve({ status: await subscriptionStatus(kind) });
    });
  });
  pending.set(kind, login);
  return login;
}
