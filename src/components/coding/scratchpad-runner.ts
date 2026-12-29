import type { RunnerRequest } from "@/core/contracts/runner";

export const SCRATCHPAD_ENTRYPOINT = "__bagu_scratchpad_entry";
export const MAX_SCRATCHPAD_BYTES = 16_384;
export const DEFAULT_SCRATCHPAD_TIMEOUT_MS = 3_000;

/**
 * Wraps user code + a custom mini scratchpad snippet into a single supervised
 * RunnerRequest without modifying runner/*.py or grading against fixtures.
 *
 * User code stays at line 1 so syntax/runtime line numbers match the editor.
 * The snippet is base64-encoded so any quotes, newlines, or Unicode stay safe.
 */
export function buildScratchpadRunnerRequest(params: {
  code: string;
  snippet: string;
  timeoutMs?: number;
  seed?: number;
}): RunnerRequest {
  const encodedSnippet = Buffer.from(params.snippet, "utf8").toString("base64");
  const wrappedCode = [
    params.code,
    "",
    `def ${SCRATCHPAD_ENTRYPOINT}():`,
    `    import base64 as _bagu_b64`,
    `    _g = globals()`,
    `    def _bagu_show(name, value):`,
    `        shape = getattr(value, "shape", None)`,
    `        dtype = getattr(value, "dtype", None)`,
    `        if shape is not None:`,
    `            print(f"{name}: shape={tuple(shape)} dtype={dtype}")`,
    `        elif isinstance(value, (list, tuple)):`,
    `            print(f"{name}: len={len(value)} preview={value[:8]}")`,
    `        else:`,
    `            print(f"{name}: {value!r}")`,
    `    _g.setdefault("show", _bagu_show)`,
    `    _src = _bagu_b64.b64decode("${encodedSnippet}").decode("utf-8")`,
    `    exec(compile(_src, "<scratchpad>", "exec"), _g)`,
    `    return True`,
    "",
  ].join("\n");

  const timeoutMs = Math.min(
    10_000,
    Math.max(500, params.timeoutMs ?? DEFAULT_SCRATCHPAD_TIMEOUT_MS),
  );

  return {
    code: wrappedCode,
    entrypoint: SCRATCHPAD_ENTRYPOINT,
    timeout_ms: timeoutMs,
    max_output_bytes: 32_768,
    seed: params.seed ?? 0,
    required_modules: [],
    fixtures: [
      {
        id: "scratchpad",
        name: "Custom scratchpad",
        args: [],
        kwargs: {},
        expected: true,
        comparator_id: "exact_equal",
        comparator_config: {},
        requires_torch: false,
        seed: params.seed ?? 0,
      },
    ],
  };
}
