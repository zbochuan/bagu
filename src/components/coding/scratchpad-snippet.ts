import type { CardFixture } from "@/core/contracts";
import { inferNestedShape, isTensorSpec } from "./test-case-metadata";

function toPythonStringLiteral(value: string): string {
  return JSON.stringify(value)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function toSafePythonLiteral(
  value: unknown,
  maxTotalLen = 400,
): string | null {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return Number.isNaN(value)
        ? 'float("nan")'
        : value > 0
          ? 'float("inf")'
          : 'float("-inf")';
    }
    return String(value);
  }
  if (typeof value === "string") {
    const encoded = toPythonStringLiteral(value);
    return encoded.length <= maxTotalLen ? encoded : null;
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    let len = 2;
    for (const item of value) {
      const encoded = toSafePythonLiteral(item, maxTotalLen);
      if (encoded === null) return null;
      len += encoded.length + 2;
      if (len > maxTotalLen) return null;
      parts.push(encoded);
    }
    return `[${parts.join(", ")}]`;
  }
  if (typeof value === "object") {
    const entries: string[] = [];
    let len = 2;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const ek = toPythonStringLiteral(k);
      const ev = toSafePythonLiteral(v, maxTotalLen);
      if (ev === null) return null;
      const pair = `${ek}: ${ev}`;
      len += pair.length + 2;
      if (len > maxTotalLen) return null;
      entries.push(pair);
    }
    return `{${entries.join(", ")}}`;
  }
  return null;
}

export function buildDefaultScratchpadSnippet(params: {
  entrypoint?: string;
  fixtures: CardFixture[];
}): string {
  const { entrypoint, fixtures } = params;
  const safeEntrypoint =
    entrypoint && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(entrypoint)
      ? entrypoint
      : null;
  if (!safeEntrypoint) {
    return `# Print intermediate values or shapes\nprint("ready")\n`;
  }
  const sample = fixtures.find((f) => !f.is_hidden);
  if (!sample) {
    return `# Call ${safeEntrypoint}(...) with a small input\nprint(${toPythonStringLiteral(safeEntrypoint)})\n`;
  }

  const lines: string[] = [
    "import numpy as np",
    `# Quick scratchpad — use show("name", tensor) or print(...)`,
  ];

  const kwEntries = Object.entries(sample.kwargs);
  if (
    kwEntries.length > 0 &&
    sample.args.length === 0 &&
    kwEntries.every(([, v]) => isTensorSpec(v))
  ) {
    const kwPairs: string[] = [];
    kwEntries.forEach(([k, raw], idx) => {
      if (!isTensorSpec(raw)) return;
      const varName = `t_${idx}`;
      const shape = raw.shape ?? inferNestedShape(raw.values) ?? [2, 3];
      const miniShape = shape.map((dim) => Math.min(dim, 2));
      const shapeExpr =
        miniShape.length === 1
          ? `(${miniShape[0]},)`
          : `(${miniShape.join(", ")})`;
      const dtype = raw.dtype === "bool" ? "bool" : "np.float32";
      if (raw.generator === "causal_mask") {
        const n = miniShape[0] ?? 2;
        lines.push(`${varName} = np.tril(np.ones((${n}, ${n}), dtype=bool))`);
      } else if (raw.dtype === "bool") {
        lines.push(`${varName} = np.ones(${shapeExpr}, dtype=bool)`);
      } else {
        lines.push(
          `${varName} = np.random.default_rng(0).standard_normal(${shapeExpr}).astype(${dtype})`,
        );
      }
      lines.push(`show(${toPythonStringLiteral(k)}, ${varName})`);
      kwPairs.push(`${toPythonStringLiteral(k)}: ${varName}`);
    });
    lines.push(`_kwargs = {${kwPairs.join(", ")}}`);
    lines.push(`res = ${safeEntrypoint}(**_kwargs)`);
    lines.push(`if isinstance(res, tuple):`);
    lines.push(`    for i, item in enumerate(res): show(f"out[{i}]", item)`);
    lines.push(`else:`);
    lines.push(`    show("out", res)`);
    return lines.join("\n") + "\n";
  }

  const encodedArgs: string[] = [];
  let argsOk = true;
  for (const a of sample.args) {
    const lit = toSafePythonLiteral(a);
    if (lit === null) {
      argsOk = false;
      break;
    }
    encodedArgs.push(lit);
  }

  const encodedKwPairs: string[] = [];
  let kwargsOk = true;
  for (const [k, v] of kwEntries) {
    const lit = toSafePythonLiteral(v);
    if (lit === null) {
      kwargsOk = false;
      break;
    }
    encodedKwPairs.push(`${toPythonStringLiteral(k)}: ${lit}`);
  }

  if (!argsOk || !kwargsOk) {
    return [
      `# Sample fixture is large — customize a small input below`,
      `# Example: res = ${safeEntrypoint}(...)`,
      `print(${toPythonStringLiteral(`Ready to test ${safeEntrypoint}`)})`,
      "",
    ].join("\n");
  }

  const callParts: string[] = [];
  if (encodedArgs.length > 0) {
    lines.push(`_args = [${encodedArgs.join(", ")}]`);
    callParts.push("*_args");
  }
  if (encodedKwPairs.length > 0) {
    lines.push(`_kwargs = {${encodedKwPairs.join(", ")}}`);
    callParts.push("**_kwargs");
  }
  lines.push(`res = ${safeEntrypoint}(${callParts.join(", ")})`);
  lines.push(`show("out", res)`);
  return lines.join("\n") + "\n";
}
