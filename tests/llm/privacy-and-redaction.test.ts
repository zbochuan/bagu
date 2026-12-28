import { describe, expect, it } from "vitest";
import {
  buildOutboundPayload,
  isLoopbackHost,
  redactText,
  redactValue,
  resolveEffectivePrivacyPolicy,
  sanitizeForLog,
} from "@/core/privacy";

describe("privacy policy lattice", () => {
  it("returns min(local_only < cloud_minimal < cloud_full)", () => {
    expect(
      resolveEffectivePrivacyPolicy("cloud_full", "cloud_full", "cloud_full"),
    ).toBe("cloud_full");
    expect(
      resolveEffectivePrivacyPolicy("cloud_full", "cloud_minimal", "cloud_full"),
    ).toBe("cloud_minimal");
    expect(
      resolveEffectivePrivacyPolicy("cloud_full", "cloud_minimal", "local_only"),
    ).toBe("local_only");
    expect(
      resolveEffectivePrivacyPolicy("local_only", "cloud_full", "cloud_full"),
    ).toBe("local_only");
    expect(
      resolveEffectivePrivacyPolicy("cloud_minimal", null, undefined),
    ).toBe("cloud_minimal");
  });

  it("strictly identifies loopback hosts and rejects spoofing attempts", () => {
    expect(isLoopbackHost("http://127.0.0.1:11434")).toBe(true);
    expect(isLoopbackHost("http://localhost:11434/api/chat")).toBe(true);
    expect(isLoopbackHost("http://[::1]:11434")).toBe(true);
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);

    expect(isLoopbackHost("https://api.openai.com/v1/chat/completions")).toBe(false);
    expect(isLoopbackHost("http://0.0.0.0:11434")).toBe(false);
    expect(isLoopbackHost("http://localhost.evil.com:11434")).toBe(false);
    expect(isLoopbackHost("http://127.0.0.1.nip.io")).toBe(false);
    expect(isLoopbackHost("http://localhost@evil.com")).toBe(false);
    expect(isLoopbackHost("http://192.168.1.50:11434")).toBe(false);
    expect(isLoopbackHost("file:///etc/passwd")).toBe(false);
    expect(isLoopbackHost("")).toBe(false);
  });
});

describe("redaction engine", () => {
  it("strips API keys, bearer tokens, .env secrets, private keys, and local paths", () => {
    const sample = [
      "openai=sk-proj-1234567890abcdefghijklmnop",
      "google=AIzaSyA12345678901234567890123456789",
      "github=ghp_1234567890abcdefghijklmnopqrstuv",
      "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def",
      "OPENAI_API_KEY=my-super-secret-value",
      'export DB_PASSWORD="top-secret-password"',
      "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEAtest\n-----END RSA PRIVATE KEY-----",
      'Traceback: File "/Users/alice/Project/bagu/src/app.py", line 42',
      "Linux path: /home/bob/secrets/notes.md",
      "Windows path: C:\\Users\\carol\\Documents\\key.txt",
    ].join("\n");

    const res = redactText(sample);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.text).not.toContain("sk-proj-");
    expect(res.text).not.toContain("AIzaSyA");
    expect(res.text).not.toContain("ghp_12345");
    expect(res.text).not.toContain("eyJhbGciOi");
    expect(res.text).not.toContain("my-super-secret-value");
    expect(res.text).not.toContain("top-secret-password");
    expect(res.text).not.toContain("BEGIN RSA PRIVATE KEY");
    expect(res.text).not.toContain("MIIEowIBAAKCAQEAtest");
    expect(res.text).not.toContain("/Users/alice");
    expect(res.text).not.toContain("/home/bob");
    expect(res.text).not.toContain("C:\\Users\\carol");

    expect(res.text).toContain("[REDACTED_API_KEY]");
    expect(res.text).toContain("Bearer [REDACTED_TOKEN]");
    expect(res.text).toContain("[REDACTED_ENV_SECRET]");
    expect(res.text).toContain("[REDACTED_PRIVATE_KEY]");
    expect(res.text).toContain("[REDACTED_PATH]");

    const kinds = new Set(res.findings.map((f) => f.kind));
    expect(kinds.has("api_key")).toBe(true);
    expect(kinds.has("bearer_token")).toBe(true);
    expect(kinds.has("env_secret")).toBe(true);
    expect(kinds.has("private_key")).toBe(true);
    expect(kinds.has("local_path")).toBe(true);
  });

  it("fails closed on restricted markers and redaction filter exceptions", () => {
    const restricted = redactText("<!-- bagu:restricted -->\nsecret interview notes");
    expect(restricted.ok).toBe(false);
    if (!restricted.ok) {
      expect(restricted.error.toLowerCase()).toContain("restricted");
    }

    const customMarker = redactText("CONFIDENTIAL_DO_NOT_SEND payload", {
      restrictedMarkers: ["CONFIDENTIAL_DO_NOT_SEND"],
    });
    expect(customMarker.ok).toBe(false);

    const threw = redactText("normal code", {
      transformHook: () => {
        throw new Error("regex engine crash");
      },
    });
    expect(threw.ok).toBe(false);
    if (!threw.ok) {
      expect(threw.error).toContain("fail-closed");
    }
  });

  it("recursively redacts objects and fails closed on nested errors", () => {
    const okRes = redactValue({
      code: "path = '/Users/dev/secret.py'",
      nested: [{ token: "ghp_abcdefghijklmnopqrstuvwxyz123456" }],
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.value.code).not.toContain("/Users/dev");
      expect(okRes.value.nested[0]?.token).toBe("[REDACTED_API_KEY]");
    }

    const badRes = redactValue({
      okField: "hello",
      badField: "[BAGU_RESTRICTED] private",
    });
    expect(badRes.ok).toBe(false);
  });

  it("sanitizeForLog redacts secrets without throwing", () => {
    const msg = sanitizeForLog(
      "Failed for sk-proj-99999999999999999999 at /Users/alice/app.ts",
    );
    expect(msg).not.toContain("sk-proj-");
    expect(msg).not.toContain("/Users/alice");
    expect(msg).toContain("[REDACTED_API_KEY]");
    expect(msg).toContain("[REDACTED_PATH]");
  });
});

describe("payload builder", () => {
  const baseSections = [
    { name: "card", tier: "core" as const, content: "Implement softmax." },
    { name: "current_code", tier: "core" as const, content: "def softmax(x): pass" },
    {
      name: "recent_history",
      tier: "history" as const,
      content: "Prior session discussed numerical stability. ".repeat(40),
    },
    {
      name: "confirmed_gaps",
      tier: "history" as const,
      content: "Learner previously struggled with broadcasting along axis=-1.",
    },
  ];

  it("excludes history sections in cloud_minimal", () => {
    const built = buildOutboundPayload({
      role: "examiner",
      workspacePolicy: "cloud_minimal",
      destination: "https://api.openai.com/v1/chat/completions",
      isLocalEndpoint: false,
      systemPrompt: "You are an examiner.",
      sections: baseSections,
      tokenBudget: 6000,
    });

    expect(built.preview.blocked).toBe(false);
    expect(built.preview.policyApplied).toBe("cloud_minimal");
    expect(built.preview.includedSections).toEqual(["card", "current_code"]);
    expect(built.preview.excludedSections).toContain("recent_history");
    expect(built.preview.excludedSections).toContain("confirmed_gaps");
    expect(built.userPrompt).not.toContain("Prior session discussed");
    expect(built.userPrompt).not.toContain("broadcasting along axis=-1");
  });

  it("includes budgeted history in cloud_full and truncates to fit tokenBudget", () => {
    const builtFull = buildOutboundPayload({
      role: "examiner",
      workspacePolicy: "cloud_full",
      destination: "https://api.openai.com/v1/chat/completions",
      isLocalEndpoint: false,
      systemPrompt: "You are an examiner.",
      sections: baseSections,
      tokenBudget: 6000,
    });

    expect(builtFull.preview.blocked).toBe(false);
    expect(builtFull.preview.includedSections).toContain("recent_history");
    expect(builtFull.preview.includedSections).toContain("confirmed_gaps");
    expect(builtFull.userPrompt).toContain("Prior session discussed");

    const builtTight = buildOutboundPayload({
      role: "examiner",
      workspacePolicy: "cloud_full",
      destination: "https://api.openai.com/v1/chat/completions",
      isLocalEndpoint: false,
      systemPrompt: "You are an examiner.",
      sections: baseSections,
      tokenBudget: 80, // 320 chars total
    });

    expect(builtTight.preview.blocked).toBe(false);
    expect(builtTight.preview.estimatedTokens).toBeLessThanOrEqual(85);
    expect(builtTight.userPrompt.length).toBeLessThan(400);
  });

  it("blocks dispatch when source is restricted or redaction throws", () => {
    const restricted = buildOutboundPayload({
      role: "examiner",
      workspacePolicy: "cloud_full",
      destination: "https://api.openai.com/v1/chat/completions",
      isLocalEndpoint: false,
      systemPrompt: "System",
      sections: baseSections,
      sourceRestricted: true,
    });
    expect(restricted.preview.blocked).toBe(true);
    expect(restricted.preview.sanitizedPayload).toBe("");
    expect(restricted.userPrompt).toBe("");

    const filterCrash = buildOutboundPayload({
      role: "examiner",
      workspacePolicy: "cloud_minimal",
      destination: "https://api.openai.com/v1/chat/completions",
      isLocalEndpoint: false,
      systemPrompt: "System",
      sections: baseSections,
      redactionOptions: {
        transformHook: () => {
          throw new Error("filter boom");
        },
      },
    });
    expect(filterCrash.preview.blocked).toBe(true);
    expect(filterCrash.preview.blockReason).toContain("fail-closed");
    expect(filterCrash.userPrompt).toBe("");
  });
});
