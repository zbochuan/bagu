// @see doc/subsystems/examiner-and-assistant.md
export const subscriptions = {
  chatgpt: {
    name: "ChatGPT", cli: "Codex", baseUrl: "https://chatgpt.com",
    bin: "BAGU_CODEX_BIN", help: "https://developers.openai.com/codex/auth/",
  },
  claude: {
    name: "Claude", cli: "Claude Code", baseUrl: "https://claude.ai",
    bin: "BAGU_CLAUDE_BIN", help: "https://code.claude.com/docs/en/setup",
  },
} as const;

export type Subscription = keyof typeof subscriptions;
export function isSubscription(kind: string): kind is Subscription {
  return Object.hasOwn(subscriptions, kind);
}

export type Connection = {
  status: "connected" | "missing" | "api_key" | "signed_out" | "pending" | "failed";
  url?: string;
};
