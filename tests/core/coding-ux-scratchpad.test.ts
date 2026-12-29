import { describe, expect, it } from "vitest";
import type { CardFixture, RunnerCaseResult } from "@/core/contracts";
import { PythonRunner } from "@/infrastructure/runner/python-runner";
import {
  buildDefaultScratchpadSnippet,
  describeFixtureValue,
  describePassCriteria,
  extractFixtureInputs,
  extractMismatchDiffs,
  partitionFixtures,
} from "@/components/coding/test-case-metadata";
import {
  EDITOR_ONBOARDING_STORAGE_KEY,
  hasAlignmentContent,
  readAlignment,
  readEditorOnboardingState,
  resolveEffectiveVimEnabled,
  shouldShowEditorOnboarding,
  writeAlignment,
  writeEditorOnboardingState,
  type StorageLike,
} from "@/components/coding/editor-preferences";
import {
  buildScratchpadRunnerRequest,
  SCRATCHPAD_ENTRYPOINT,
} from "@/components/coding/scratchpad-runner";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("editor onboarding & pre-coding alignment state", () => {
  it("prevents trapping first-time users in Vim before onboarding is completed", () => {
    const storage = createMemoryStorage();
    const initial = readEditorOnboardingState(storage);
    expect(initial).toBeNull();
    expect(shouldShowEditorOnboarding(initial)).toBe(true);
    expect(
      resolveEffectiveVimEnabled({
        onboardingState: initial,
        onboardingHydrated: true,
        sessionVimEnabled: true,
      }),
    ).toBe(false);
    expect(
      resolveEffectiveVimEnabled({
        onboardingState: initial,
        onboardingHydrated: false,
        sessionVimEnabled: true,
      }),
    ).toBe(false);

    const saved = writeEditorOnboardingState(
      { vimEnabled: true, defaultAssistLevel: "L1" },
      storage,
      "2026-12-29T00:00:00.000Z",
    );
    expect(saved.completed).toBe(true);
    expect(shouldShowEditorOnboarding(readEditorOnboardingState(storage))).toBe(false);
    expect(
      resolveEffectiveVimEnabled({
        onboardingState: saved,
        onboardingHydrated: true,
        sessionVimEnabled: true,
      }),
    ).toBe(true);
    expect(
      resolveEffectiveVimEnabled({
        onboardingState: saved,
        onboardingHydrated: true,
        sessionVimEnabled: false,
      }),
    ).toBe(false);
  });

  it("ignores corrupt onboarding JSON in storage", () => {
    const storage = createMemoryStorage();
    storage.setItem(EDITOR_ONBOARDING_STORAGE_KEY, "{not valid json");
    expect(readEditorOnboardingState(storage)).toBeNull();
  });

  it("persists per-session pre-coding alignment notes", () => {
    const storage = createMemoryStorage();
    const empty = readAlignment("sess_1", storage);
    expect(hasAlignmentContent(empty)).toBe(false);

    writeAlignment(
      "sess_1",
      {
        shapeChain: "(B,H,Sq,dk) @ (B,H,dk,Sk) -> (B,H,Sq,Sk)",
        timeComplexity: "O(B·H·Sq·Sk·dk)",
        spaceComplexity: "O(B·H·Sq·Sk)",
        edgeCases: "mask broadcast",
      },
      storage,
    );
    const loaded = readAlignment("sess_1", storage);
    expect(hasAlignmentContent(loaded)).toBe(true);
    expect(loaded.shapeChain).toContain("Sq,Sk");
    expect(hasAlignmentContent(readAlignment("sess_2", storage))).toBe(false);
  });
});

describe("public test metadata & Expected vs. Actual diff parsing", () => {
  const sampleFixtures: CardFixture[] = [
    {
      id: "sdpa_4d",
      name: "4D multi-head attention",
      description: "Key padding mask broadcast test",
      seed: 21,
      args: [],
      kwargs: {
        q: { __bagu_tensor__: true, generator: "randn", shape: [2, 4, 3, 6], dtype: "float32" },
        mask: {
          __bagu_tensor__: true,
          dtype: "bool",
          values: [[[[true, true, false, false, false]]], [[[true, true, true, true, false]]]],
        },
      },
      comparator_id: "attention_properties",
      comparator_config: {
        atol: 1e-5,
        rtol: 1e-5,
        causal: true,
        mask_shape: [2, 1, 1, 5],
        check_reference: true,
      },
      requires_torch: false,
      is_hidden: false,
    },
    {
      id: "hidden_edge",
      name: "All masked row",
      args: [],
      kwargs: { x: [1, 2, 3] },
      comparator_id: "tensor_allclose",
      comparator_config: {},
      requires_torch: false,
      is_hidden: true,
    },
  ];

  it("separates public fixtures from hidden edge cases and infers tensor shapes", () => {
    const { publicFixtures, hiddenFixtures } = partitionFixtures(sampleFixtures);
    expect(publicFixtures).toHaveLength(1);
    expect(hiddenFixtures).toHaveLength(1);

    const inputs = extractFixtureInputs(publicFixtures[0]!);
    expect(inputs[0]?.label).toBe("q");
    expect(inputs[0]?.value.shape).toEqual([2, 4, 3, 6]);
    expect(inputs[0]?.value.dtype).toBe("float32");
    expect(inputs[1]?.label).toBe("mask");
    expect(inputs[1]?.value.shape).toEqual([2, 1, 1, 5]);
    expect(inputs[1]?.value.dtype).toBe("bool");

    const criteria = describePassCriteria(publicFixtures[0]!);
    expect(criteria).toContain("attention_properties");
    expect(criteria).toContain("causal=true");
    expect(criteria).toContain("mask=(2, 1, 1, 5)");
    expect(criteria).toContain("ref check");
  });

  it("describes plain arrays and scalars", () => {
    expect(describeFixtureValue([[1, 2, 3], [4, 5, 6]]).shape).toEqual([2, 3]);
    expect(describeFixtureValue(true).preview).toBe("True");
    expect(describeFixtureValue(null).preview).toBe("None");
  });

  it("builds valid Python default scratchpad snippets for tensors and args", () => {
    const tensorSnippet = buildDefaultScratchpadSnippet({
      entrypoint: "scaled_dot_product_attention",
      fixtures: sampleFixtures,
    });
    expect(tensorSnippet).toContain('show("q", q)');
    expect(tensorSnippet).toContain("scaled_dot_product_attention(q=q, mask=mask)");

    const algoSnippet = buildDefaultScratchpadSnippet({
      entrypoint: "check_flags",
      fixtures: [
        {
          id: "algo_1",
          name: "bool arg",
          args: [[1, 2], true, null],
          kwargs: {},
          comparator_id: "exact_equal",
          comparator_config: {},
          requires_torch: false,
          is_hidden: false,
        },
      ],
    });
    expect(algoSnippet).toContain("check_flags([1, 2], True, None)");
  });

  it("extracts structured shape, dtype, NaN/Inf, and numeric diffs", () => {
    const base: RunnerCaseResult = {
      id: "c1",
      name: "case",
      verdict: "WA",
      passed: false,
      phase: "validation",
      execution_ms: 1,
      validation_ms: 1,
      message: "",
      details: {},
    };

    const shapeDiff = extractMismatchDiffs({
      ...base,
      details: { actual_shape: [2, 4, 3, 5], expected_shape: [2, 4, 3, 6] },
    });
    expect(shapeDiff[0]).toMatchObject({
      kind: "shape",
      expected: "(2, 4, 3, 6)",
      actual: "(2, 4, 3, 5)",
      mismatchedAxes: [3],
    });

    const parsedShapeDiff = extractMismatchDiffs({
      ...base,
      message: "softmax shape mismatch vs reference: [2, 3] != [2, 4]",
    });
    expect(parsedShapeDiff[0]).toMatchObject({
      kind: "shape",
      expected: "(2, 4)",
      actual: "(2, 3)",
      mismatchedAxes: [1],
    });

    const numericDiff = extractMismatchDiffs({
      ...base,
      details: {
        max_abs_err: 0.125,
        max_rel_err: 0.5,
        mismatch_count: 3,
        total_elements: 12,
        first_mismatch: { index: [0, 2], actual: 0.25, expected: 0.375 },
      },
    });
    expect(numericDiff[0]).toMatchObject({
      kind: "numeric",
      label: "Value mismatch @ [0, 2]",
      expected: "0.375",
      actual: "0.25",
    });

    const nanDiff = extractMismatchDiffs({
      ...base,
      details: { nan_count: 2, inf_count: 1, actual_shape: [2, 3] },
    });
    expect(nanDiff[0]).toMatchObject({
      kind: "nan_inf",
      actual: "2 NaN, 1 Inf",
    });

    expect(extractMismatchDiffs({ ...base, passed: true, verdict: "AC" })).toEqual([]);
  });
});

describe("custom scratchpad runner integration", () => {
  const runner = new PythonRunner();

  it("executes scratchpad snippet with show() helper and captures stdout", async () => {
    const req = buildScratchpadRunnerRequest({
      code: [
        "import numpy as np",
        "def mat_mul(a, b):",
        "    return a @ b",
      ].join("\n"),
      snippet: [
        'a = np.zeros((2, 3), dtype=np.float32)',
        'b = np.ones((3, 4), dtype=np.float32)',
        'out = mat_mul(a, b)',
        'show("out", out)',
        'print("quotes: \'ok\' \\"ok\\" unicode: 张量")',
      ].join("\n"),
    });
    expect(req.entrypoint).toBe(SCRATCHPAD_ENTRYPOINT);

    const res = await runner.execute(req);
    expect(res.verdict).toBe("AC");
    expect(res.stdout).toContain("out: shape=(2, 4) dtype=float32");
    expect(res.stdout).toContain("unicode: 张量");
  });

  it("preserves user code line numbers and identifies <scratchpad> errors", async () => {
    const badSnippetReq = buildScratchpadRunnerRequest({
      code: "def ok(x):\n    return x\n",
      snippet: 'raise ValueError("boom")\n',
    });
    const res = await runner.execute(badSnippetReq);
    expect(res.verdict).toBe("RE");
    expect(res.cases[0]?.error).toContain("<scratchpad>");
    expect(res.cases[0]?.error).toContain("ValueError: boom");

    const badUserCodeReq = buildScratchpadRunnerRequest({
      code: "def broken(:\n    pass\n",
      snippet: "print('hi')\n",
    });
    const syn = await runner.execute(badUserCodeReq);
    expect(syn.verdict).toBe("SYNTAX_ERROR");
    expect(syn.error).toContain("line 1");
  });
});
