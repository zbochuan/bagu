import type {
  CardFixture,
  RunnerCaseResult,
  RunnerResult,
} from "@/core/contracts";

export interface DescribedValue {
  kind: "tensor" | "array" | "scalar" | "null";
  shape: number[] | null;
  dtype?: string;
  generator?: string;
  preview: string;
}

export interface FixtureArgEntry {
  label: string;
  value: DescribedValue;
}

export interface MismatchDiffEntry {
  kind: "shape" | "dtype" | "numeric" | "nan_inf" | "value";
  label: string;
  expected: string;
  actual: string;
  meta?: string;
  mismatchedAxes?: number[];
}

export function partitionFixtures(fixtures: CardFixture[]): {
  publicFixtures: CardFixture[];
  hiddenFixtures: CardFixture[];
} {
  const publicFixtures: CardFixture[] = [];
  const hiddenFixtures: CardFixture[] = [];
  for (const fx of fixtures) {
    if (fx.is_hidden) {
      hiddenFixtures.push(fx);
    } else {
      publicFixtures.push(fx);
    }
  }
  return { publicFixtures, hiddenFixtures };
}

export function isTensorSpec(value: unknown): value is {
  __bagu_tensor__: true;
  shape?: number[];
  dtype?: string;
  generator?: string;
  values?: unknown;
  value?: number;
  min?: number;
  max?: number;
  low?: number;
  high?: number;
} {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<string, unknown>).__bagu_tensor__ === true
  );
}

export function inferNestedShape(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const dims: number[] = [];
  let cur: unknown = value;
  while (Array.isArray(cur)) {
    dims.push(cur.length);
    if (cur.length === 0) break;
    cur = cur[0];
  }
  return dims;
}

export function formatShapeTuple(shape: number[]): string {
  return `(${shape.join(", ")})`;
}

function formatScalar(value: unknown): string {
  if (value === null) return "None";
  if (value === undefined) return "—";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "number") {
    if (Number.isInteger(value)) return String(value);
    if (Math.abs(value) >= 1e5 || (Math.abs(value) > 0 && Math.abs(value) < 1e-3)) {
      return value.toExponential(2);
    }
    return String(Number(value.toPrecision(6)));
  }
  if (typeof value === "string") {
    return value.length > 60 ? `"${value.slice(0, 57)}..."` : `"${value}"`;
  }
  try {
    const s = JSON.stringify(value);
    return s.length > 72 ? `${s.slice(0, 69)}...` : s;
  } catch {
    return String(value);
  }
}

function formatCompactArray(value: unknown, maxLen = 96): string {
  try {
    const raw = JSON.stringify(value);
    return raw.length > maxLen ? `${raw.slice(0, maxLen - 3)}...` : raw;
  } catch {
    return "[...]";
  }
}

export function describeFixtureValue(value: unknown): DescribedValue {
  if (value === null || value === undefined) {
    return { kind: "null", shape: null, preview: "None" };
  }
  if (isTensorSpec(value)) {
    const shape = Array.isArray(value.shape)
      ? value.shape
      : inferNestedShape(value.values);
    const dtype = value.dtype ?? "float32";
    const generator = value.generator;
    let preview = "";
    if (value.values !== undefined) {
      preview = formatCompactArray(value.values);
    } else if (generator === "full" && value.value !== undefined) {
      preview = `full(${value.value})`;
    } else if (generator) {
      const range =
        value.min !== undefined || value.max !== undefined
          ? ` [${value.min ?? 0}, ${value.max ?? 1}]`
          : value.low !== undefined || value.high !== undefined
            ? ` [${value.low ?? 0}, ${value.high ?? 1})`
            : "";
      preview = `${generator}${range}`;
    } else {
      preview = shape ? `tensor ${formatShapeTuple(shape)}` : "tensor";
    }
    return {
      kind: "tensor",
      shape,
      dtype,
      generator,
      preview,
    };
  }
  if (Array.isArray(value)) {
    const shape = inferNestedShape(value);
    return {
      kind: "array",
      shape: shape && shape.length > 0 ? shape : [0],
      preview: formatCompactArray(value),
    };
  }
  return {
    kind: "scalar",
    shape: null,
    preview: formatScalar(value),
  };
}

export function extractFixtureInputs(fixture: CardFixture): FixtureArgEntry[] {
  const entries: FixtureArgEntry[] = [];
  fixture.args.forEach((arg, idx) => {
    entries.push({
      label: `arg${idx}`,
      value: describeFixtureValue(arg),
    });
  });
  for (const [key, val] of Object.entries(fixture.kwargs)) {
    entries.push({
      label: key,
      value: describeFixtureValue(val),
    });
  }
  return entries;
}

export function describePassCriteria(fixture: CardFixture): string[] {
  const cfg = fixture.comparator_config ?? {};
  const parts: string[] = [fixture.comparator_id];
  if (cfg.atol !== undefined) parts.push(`atol=${cfg.atol}`);
  if (cfg.rtol !== undefined) parts.push(`rtol=${cfg.rtol}`);
  if (cfg.expected_shape ?? cfg.shape) {
    const s = (cfg.expected_shape ?? cfg.shape)!;
    parts.push(`shape=${formatShapeTuple(s)}`);
  }
  if (cfg.expected_dtype ?? cfg.dtype) {
    parts.push(`dtype=${cfg.expected_dtype ?? cfg.dtype}`);
  }
  if (cfg.mask_shape) {
    parts.push(`mask=${formatShapeTuple(cfg.mask_shape)}`);
  }
  if (cfg.causal || cfg.is_causal) parts.push("causal=true");
  if (cfg.axis !== undefined || cfg.dim !== undefined) {
    parts.push(`axis=${cfg.axis ?? cfg.dim}`);
  }
  if (cfg.sum_to_one) parts.push("sum=1");
  if (cfg.check_reference) parts.push("ref check");
  if (cfg.check_grad) parts.push("grad check");
  if (cfg.finite_only) parts.push("finite only");
  if (cfg.inner_unordered) parts.push("inner unordered");
  return parts;
}

function parseShapeArray(raw: unknown): number[] | null {
  if (Array.isArray(raw) && raw.every((n) => typeof n === "number")) {
    return raw as number[];
  }
  return null;
}

function computeMismatchedAxes(
  expected: number[],
  actual: number[],
): number[] {
  const maxLen = Math.max(expected.length, actual.length);
  const bad: number[] = [];
  for (let i = 0; i < maxLen; i++) {
    if (expected[i] !== actual[i]) bad.push(i);
  }
  return bad;
}

function formatMetricValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    if (Number.isInteger(val)) return String(val);
    if (Math.abs(val) >= 1e4 || (Math.abs(val) > 0 && Math.abs(val) < 1e-3)) {
      return val.toExponential(3);
    }
    return String(Number(val.toPrecision(6)));
  }
  return formatScalar(val);
}

export function parseShapeMismatchFromMessage(
  text: string,
): { actual: number[]; expected: number[] } | null {
  const match = text.match(
    /shape mismatch[^\[]*\[([0-9,\s]*)\]\s*!=\s*\[([0-9,\s]*)\]/i,
  );
  if (!match) return null;
  const parse = (s: string) =>
    s
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isFinite(n));
  return {
    actual: parse(match[1] ?? ""),
    expected: parse(match[2] ?? ""),
  };
}

export function extractMismatchDiffs(
  caseResult: RunnerCaseResult,
): MismatchDiffEntry[] {
  if (caseResult.passed) return [];
  const d = (caseResult.details ?? {}) as Record<string, unknown>;
  const diffs: MismatchDiffEntry[] = [];

  // 1. Shape mismatch (details first, then message fallback)
  let actualShape = parseShapeArray(d.actual_shape);
  let expectedShape = parseShapeArray(d.expected_shape);
  if (!actualShape || !expectedShape) {
    const parsed = parseShapeMismatchFromMessage(
      `${caseResult.message} ${caseResult.error ?? ""}`,
    );
    if (parsed) {
      actualShape = parsed.actual;
      expectedShape = parsed.expected;
    }
  }
  if (actualShape && expectedShape) {
    const isDiff =
      actualShape.length !== expectedShape.length ||
      actualShape.some((dim, i) => dim !== expectedShape![i]);
    if (isDiff) {
      diffs.push({
        kind: "shape",
        label: "Shape mismatch",
        expected: formatShapeTuple(expectedShape),
        actual: formatShapeTuple(actualShape),
        mismatchedAxes: computeMismatchedAxes(expectedShape, actualShape),
      });
    }
  }

  // 2. Dtype mismatch
  if (
    typeof d.actual_dtype === "string" &&
    typeof d.expected_dtype === "string" &&
    d.actual_dtype !== d.expected_dtype
  ) {
    diffs.push({
      kind: "dtype",
      label: "Dtype mismatch",
      expected: d.expected_dtype,
      actual: d.actual_dtype,
    });
  }

  // 3. NaN / Inf policy violation
  const nanCount = typeof d.nan_count === "number" ? d.nan_count : 0;
  const infCount = typeof d.inf_count === "number" ? d.inf_count : 0;
  if (nanCount > 0 || infCount > 0) {
    const parts: string[] = [];
    if (nanCount > 0) parts.push(`${nanCount} NaN`);
    if (infCount > 0) parts.push(`${infCount} Inf`);
    diffs.push({
      kind: "nan_inf",
      label: "Non-finite output",
      expected: "finite values only",
      actual: parts.join(", "),
      meta: actualShape ? `shape ${formatShapeTuple(actualShape)}` : undefined,
    });
  }

  // 4. First numeric mismatch + error bounds
  const firstMismatch = d.first_mismatch as
    | { index?: unknown; actual?: unknown; expected?: unknown }
    | undefined;
  if (firstMismatch && typeof firstMismatch === "object") {
    const idx = Array.isArray(firstMismatch.index)
      ? `[${firstMismatch.index.join(", ")}]`
      : "";
    const metaParts: string[] = [];
    if (d.max_abs_err !== undefined) {
      metaParts.push(`max_abs=${formatMetricValue(d.max_abs_err)}`);
    }
    if (d.max_rel_err !== undefined) {
      metaParts.push(`max_rel=${formatMetricValue(d.max_rel_err)}`);
    }
    if (
      typeof d.mismatch_count === "number" &&
      typeof d.total_elements === "number"
    ) {
      metaParts.push(`${d.mismatch_count}/${d.total_elements} elems`);
    }
    diffs.push({
      kind: "numeric",
      label: idx ? `Value mismatch @ ${idx}` : "Value mismatch",
      expected: formatMetricValue(firstMismatch.expected),
      actual: formatMetricValue(firstMismatch.actual),
      meta: metaParts.join(" · ") || undefined,
    });
  } else if (d.max_abs_err !== undefined && diffs.length === 0) {
    diffs.push({
      kind: "numeric",
      label: "Tolerance exceeded",
      expected: "within tolerance",
      actual: `max_abs=${formatMetricValue(d.max_abs_err)}`,
    });
  }

  // 5. Generic expected/actual fallback (e.g. exact_equal)
  if (diffs.length === 0 && ("actual" in d || "expected" in d)) {
    diffs.push({
      kind: "value",
      label: "Value mismatch",
      expected: formatMetricValue(d.expected),
      actual: formatMetricValue(d.actual),
    });
  }

  return diffs;
}

export interface PartitionedRunResults {
  publicCases: RunnerCaseResult[];
  hiddenSummary: {
    total: number;
    passed: number;
    failed: number;
  };
  topLevelError: string | null;
}

export function partitionRunResults(
  fixtures: CardFixture[],
  latestRun: RunnerResult,
): PartitionedRunResults {
  const hiddenIds = new Set(
    fixtures.filter((fx) => fx.is_hidden).map((fx) => fx.id),
  );
  const publicCases: RunnerCaseResult[] = [];
  const hiddenCases: RunnerCaseResult[] = [];

  for (const tc of latestRun.cases) {
    if (hiddenIds.has(tc.id)) {
      hiddenCases.push(tc);
    } else {
      publicCases.push(tc);
    }
  }

  const hiddenPassed = hiddenCases.filter((tc) => tc.passed).length;
  const hiddenFailed = hiddenCases.length - hiddenPassed;

  let topLevelError = latestRun.error ?? null;
  if (topLevelError && hiddenFailed > 0) {
    const matchesHidden = hiddenCases.some(
      (tc) =>
        !tc.passed &&
        (topLevelError === tc.error || topLevelError === tc.message),
    );
    if (matchesHidden) {
      topLevelError = null;
    }
  }

  return {
    publicCases,
    hiddenSummary: {
      total: hiddenCases.length,
      passed: hiddenPassed,
      failed: hiddenFailed,
    },
    topLevelError,
  };
}

export { buildDefaultScratchpadSnippet } from "./scratchpad-snippet";
