import { makeExaminerRequest, makeEvaluatorRequest } from "./requests";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EvaluatorAdapter, ExaminerAdapter, OutboundLlmClient } from "@/infrastructure/llm";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("OutboundLlmClient privacy & security enforcement", () => {
  it("makes ZERO outbound HTTP calls in local_only for any non-loopback host", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("fetch must not be called"));

    const client = new OutboundLlmClient({
      endpoint: {
        kind: "openai_compatible",
        baseUrl: "https://api.openai.com",
        model: "gpt-4o-mini",
        apiKey: "sk-proj-secretkey1234567890abcdef",
        optedIn: true,
      },
    });

    const directResult = await client.send({
      role: "examiner",
      effectivePolicy: "local_only",
      messages: [{ role: "user", content: "hello" }],
    });
    expect(directResult.ok).toBe(false);
    if (!directResult.ok) {
      expect(directResult.code).toBe("BLOCKED_BY_POLICY");
      expect(directResult.manualFallback).toBe(true);
    }

    const examiner = new ExaminerAdapter(client);
    const examinerResp = await examiner.respond(makeExaminerRequest(), {
      effectivePolicy: "local_only",
    });
    expect(examinerResp.isFallback).toBe(true);

    const evaluator = new EvaluatorAdapter(client);
    const evalResp = await evaluator.evaluate(makeEvaluatorRequest(), {
      effectivePolicy: "local_only",
    });
    expect(evalResp.model).toBe("manual-fallback");

    // Also test workspace/session/source lattice downgrading cloud_full -> local_only
    const latticeResult = await client.send({
      role: "examiner",
      effectivePolicy: "cloud_full",
      workspacePolicy: "cloud_full",
      sessionPolicy: "cloud_full",
      sourcePolicy: "local_only",
      messages: [{ role: "user", content: "hello" }],
    });
    expect(latticeResult.ok).toBe(false);
    if (!latticeResult.ok) {
      expect(latticeResult.code).toBe("BLOCKED_BY_POLICY");
    }

    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it("allows loopback Ollama calls in local_only without API keys", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ message: { content: "What happens to variance as d_k grows?" } }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const client = new OutboundLlmClient({
      endpoint: {
        kind: "local_ollama",
        baseUrl: "http://127.0.0.1:11434",
        model: "qwen2.5-coder:7b",
      },
    });

    const examiner = new ExaminerAdapter(client);
    const resp = await examiner.respond(
      makeExaminerRequest({ stage: "FOLLOW_UP" }),
      { effectivePolicy: "local_only" },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("http://127.0.0.1:11434/api/chat");
    expect(resp.isFallback).toBe(false);
    expect(resp.model).toBe("qwen2.5-coder:7b");
    expect(resp.message).toContain("variance");
  });

  it("blocks non-opted-in remote endpoints even in cloud_minimal", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const client = new OutboundLlmClient({
      endpoint: {
        kind: "openai_compatible",
        baseUrl: "https://api.openai.com",
        model: "gpt-4o-mini",
        optedIn: false,
      },
    });

    const res = await client.send({
      role: "examiner",
      effectivePolicy: "cloud_minimal",
      messages: [{ role: "user", content: "hello" }],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("BLOCKED_NOT_OPTED_IN");
    }
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it("redacts secrets in outbound payloads and never logs raw API keys or user code", async () => {
    const logs: string[] = [];
    let capturedBody = "";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      capturedBody = String(init?.body ?? "");
      return new Response("server boom", { status: 500 });
    });

    const secretKey = "sk-proj-TOPSECRETKEYVALUE1234567890";
    const client = new OutboundLlmClient({
      endpoint: {
        kind: "openai_compatible",
        baseUrl: "https://api.openai.com",
        model: "gpt-4o-mini",
        apiKey: secretKey,
        optedIn: true,
      },
      logger: (msg) => logs.push(msg),
    });

    const userCode = "token = 'ghp_1234567890abcdefghijklmnopqrstuv'\n# /Users/alice/secret.py";
    await client.send({
      role: "examiner",
      effectivePolicy: "cloud_minimal",
      messages: [{ role: "user", content: userCode }],
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(capturedBody).not.toContain("ghp_1234567890");
    expect(capturedBody).not.toContain("/Users/alice/secret.py");
    expect(capturedBody).toContain("[REDACTED_API_KEY]");
    expect(capturedBody).toContain("[REDACTED_PATH]");

    const joinedLogs = logs.join("\n");
    expect(joinedLogs).not.toContain(secretKey);
    expect(joinedLogs).not.toContain("ghp_1234567890");
    expect(joinedLogs).not.toContain("/Users/alice/secret.py");
  });
});
