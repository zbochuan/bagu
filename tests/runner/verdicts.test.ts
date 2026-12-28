import { describe, expect, it } from "vitest";

import { RunnerResultSchema } from "@/core/contracts/runner";
import { PythonRunner } from "@/infrastructure/runner/python-runner";

import { makeRequest } from "./request";

const SOFTMAX_STABLE_CODE = `
import numpy as np

def softmax(x, axis=-1):
    arr = np.asarray(x, dtype=np.float64)
    shifted = arr - np.max(arr, axis=axis, keepdims=True)
    exps = np.exp(shifted)
    return exps / np.sum(exps, axis=axis, keepdims=True)
`;

const ATTENTION_CODE = `
import numpy as np

def attention(q, k, v, mask=None, causal=False, mask_kind="auto"):
    q = np.asarray(q, dtype=np.float64)
    k = np.asarray(k, dtype=np.float64)
    v = np.asarray(v, dtype=np.float64)
    d_k = k.shape[-1]
    scores = np.matmul(q, np.swapaxes(k, -1, -2)) / np.sqrt(d_k)
    if causal:
        sq, sk = scores.shape[-2], scores.shape[-1]
        cmask = np.triu(np.ones((sq, sk), dtype=bool), k=1)
        scores = np.where(cmask, -np.inf, scores)
    if mask is not None:
        m = np.asarray(mask)
        if mask_kind == "boolean_keep" or (mask_kind == "auto" and m.dtype == np.bool_):
            scores = np.where(m, scores, -np.inf)
        elif mask_kind == "boolean_mask":
            scores = np.where(m, -np.inf, scores)
        else:
            scores = scores + m
    shifted = scores - np.max(scores, axis=-1, keepdims=True)
    exps = np.exp(shifted)
    weights = exps / np.sum(exps, axis=-1, keepdims=True)
    out = np.matmul(weights, v)
    return out.astype(np.float32), weights.astype(np.float32)
`;

describe("PythonRunner supervisor (WS-B Part 2)", () => {
  const runner = new PythonRunner({ maxConcurrent: 2 });

  it("verifies softmax extreme values, axis, shape, dtype, and rejects NaN", async () => {
    const res = await runner.execute(
      makeRequest({
        code: SOFTMAX_STABLE_CODE,
        entrypoint: "softmax",
        fixtures: [
          {
            id: "sm-pos",
            name: "extreme positive",
            args: [[[1e4, 1e4 + 1, 1e4 + 2], [1e4, 1e4, 1e4]]],
            kwargs: { axis: -1 },
            expected: null,
            comparator_id: "softmax_properties",
            comparator_config: {
              axis: -1,
              shape: [2, 3],
              dtype: "float64",
              atol: 1e-6,
              rtol: 1e-6,
            },
            requires_torch: false,
          },
          {
            id: "sm-neg",
            name: "extreme negative",
            args: [[[-1e4, -1e4 - 1, -1e4 + 2]]],
            kwargs: { axis: -1 },
            expected: null,
            comparator_id: "softmax_properties",
            comparator_config: {
              axis: -1,
              shape: [1, 3],
              dtype: "float64",
              atol: 1e-6,
              rtol: 1e-6,
            },
            requires_torch: false,
          },
        ],
      }),
    );

    expect(RunnerResultSchema.safeParse(res).success).toBe(true);
    expect(res.verdict).toBe("AC");
    expect(res.python_version?.startsWith("3.12.")).toBe(true);
    expect(res.startup_ms).toBeGreaterThanOrEqual(0);
    expect(res.import_ms).toBeGreaterThanOrEqual(0);
    expect(res.execution_ms).toBeGreaterThanOrEqual(0);
    expect(res.validation_ms).toBeGreaterThanOrEqual(0);

    const naiveRes = await runner.execute(
      makeRequest({
        code: `import numpy as np\ndef softmax(x): e = np.exp(np.asarray(x, dtype=np.float64)); return e / np.sum(e, axis=-1, keepdims=True)`,
        entrypoint: "softmax",
        fixtures: [
          {
            id: "sm-nan",
            name: "naive overflow",
            args: [[1e4, 1e4 + 1]],
            kwargs: {},
            expected: null,
            comparator_id: "softmax_properties",
            comparator_config: { axis: -1 },
            requires_torch: false,
          },
        ],
      }),
    );
    expect(naiveRes.verdict).toBe("WA");
    expect(naiveRes.cases[0]?.message).toContain("NaN");
  });

  it("verifies attention with multiple broadcastable mask shapes", async () => {
    const qSpec = { __bagu_tensor__: true, generator: "randn", shape: [2, 3, 4, 5], dtype: "float32", seed: 1 };
    const kSpec = { __bagu_tensor__: true, generator: "randn", shape: [2, 3, 6, 5], dtype: "float32", seed: 2 };
    const vSpec = { __bagu_tensor__: true, generator: "randn", shape: [2, 3, 6, 7], dtype: "float32", seed: 3 };

    const res = await runner.execute(
      makeRequest({
        code: ATTENTION_CODE,
        entrypoint: "attention",
        fixtures: [
          {
            id: "attn-2d",
            name: "mask (Q, K)",
            args: [
              qSpec,
              kSpec,
              vSpec,
              {
                __bagu_tensor__: true,
                values: [
                  [0, 0, 0, 0, -1e9, -1e9],
                  [0, 0, 0, -1e9, -1e9, -1e9],
                  [0, 0, 0, 0, 0, -1e9],
                  [0, 0, 0, 0, 0, 0],
                ],
                dtype: "float32",
              },
            ],
            kwargs: {},
            expected: null,
            comparator_id: "attention_properties",
            comparator_config: {
              shape: [2, 3, 4, 7],
              dtype: "float32",
              atol: 1e-4,
              rtol: 1e-4,
            },
            requires_torch: false,
          },
          {
            id: "attn-111k",
            name: "mask (1, 1, 1, K)",
            args: [
              qSpec,
              kSpec,
              vSpec,
              {
                __bagu_tensor__: true,
                values: [[[[true, true, true, true, false, false]]]],
                dtype: "bool",
              },
            ],
            kwargs: { mask_kind: "boolean_keep" },
            expected: null,
            comparator_id: "attention_properties",
            comparator_config: {
              shape: [2, 3, 4, 7],
              dtype: "float32",
              atol: 1e-4,
              rtol: 1e-4,
            },
            requires_torch: false,
          },
          {
            id: "attn-causal",
            name: "causal mask",
            args: [qSpec, kSpec, vSpec],
            kwargs: { causal: true },
            expected: null,
            comparator_id: "attention_properties",
            comparator_config: {
              shape: [2, 3, 4, 7],
              dtype: "float32",
              atol: 1e-4,
              rtol: 1e-4,
              causal: true,
            },
            requires_torch: false,
          },
        ],
      }),
    );

    expect(res.verdict).toBe("AC");
    expect(res.cases).toHaveLength(3);
  });

  it("classifies SYNTAX_ERROR, RE, WA, and RUNNER_ERROR accurately", async () => {
    const syn = await runner.execute(makeRequest({ code: "def oops(:\n  pass" }));
    expect(syn.verdict).toBe("SYNTAX_ERROR");
    expect(syn.phase).toBe("syntax");

    const re = await runner.execute(
      makeRequest({
        code: "def boom(x): return 1 / 0",
        entrypoint: "boom",
      }),
    );
    expect(re.verdict).toBe("RE");
    expect(re.error).toContain("ZeroDivisionError");

    const wa = await runner.execute(
      makeRequest({
        code: "def solve(x): return x + 1",
      }),
    );
    expect(wa.verdict).toBe("WA");

    const missingMod = await runner.execute(
      makeRequest({
        required_modules: ["nonexistent_bagu_test_mod_999"],
      }),
    );
    expect(missingMod.verdict).toBe("RUNNER_ERROR");
    expect(missingMod.phase).toBe("import");

    // Unknown comparator bypassed past TS schema to test Python-side defense in depth
    const unknownCmp = await runner.execute({
      ...makeRequest({}),
      fixtures: [
        {
          id: "u1",
          name: "unknown",
          args: [],
          kwargs: {},
          expected: 1,
          // @ts-expect-error intentionally testing runtime rejection of unknown comparator
          comparator_id: "eval_python_hook",
          comparator_config: {},
          requires_torch: false,
        },
      ],
    });
    expect(unknownCmp.verdict).toBe("RUNNER_ERROR");
  });

});
