import { type RunnerRequest } from "@/core/contracts/runner";

export function makeRequest(overrides: Partial<RunnerRequest>): RunnerRequest {
  return {
    code: "def solve(x): return x",
    entrypoint: "solve",
    timeout_ms: 5_000,
    max_output_bytes: 65_536,
    seed: 42,
    required_modules: [],
    fixtures: [
      {
        id: "case-1",
        name: "basic",
        args: [1],
        kwargs: {},
        expected: 1,
        comparator_id: "exact_equal",
        comparator_config: {},
        requires_torch: false,
      },
    ],
    ...overrides,
  };
}
