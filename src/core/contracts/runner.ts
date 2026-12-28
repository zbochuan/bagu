// @see doc/subsystems/runner-and-privacy.md
import { z } from "zod";
import { ApprovedComparatorIdSchema, RunVerdictSchema } from "./common";
import { ComparatorConfigSchema, InputBackendSchema } from "./card";

export const RunnerFixtureInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  args: z.array(z.unknown()).default([]),
  kwargs: z.record(z.string(), z.unknown()).default({}),
  expected: z.unknown().nullable().optional(),
  comparator_id: ApprovedComparatorIdSchema,
  comparator_config: ComparatorConfigSchema.default({}),
  requires_torch: z.boolean().default(false),
  input_backend: InputBackendSchema.optional(),
  seed: z.number().int().nullable().optional(),
});
export type RunnerFixtureInput = z.infer<typeof RunnerFixtureInputSchema>;

export const RunnerRequestSchema = z.object({
  code: z.string(),
  entrypoint: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  timeout_ms: z.number().int().positive().max(30_000).default(5_000),
  max_output_bytes: z.number().int().positive().max(1_048_576).default(65_536),
  seed: z.number().int().default(0),
  required_modules: z.array(z.string().min(1)).default([]),
  fixtures: z.array(RunnerFixtureInputSchema).min(1),
});
export type RunnerRequest = z.infer<typeof RunnerRequestSchema>;

export const RunnerPhaseSchema = z.enum([
  "startup",
  "import",
  "syntax",
  "execution",
  "validation",
  "complete",
]);
export type RunnerPhase = z.infer<typeof RunnerPhaseSchema>;

export const RunnerCaseResultSchema = z.object({
  id: z.string(),
  name: z.string(),
  verdict: RunVerdictSchema,
  passed: z.boolean(),
  phase: RunnerPhaseSchema.default("complete"),
  comparator_id: z.string().optional(),
  seed: z.number().int().nullable().optional(),
  execution_ms: z.number().nonnegative(),
  validation_ms: z.number().nonnegative().default(0),
  message: z.string().default(""),
  error: z.string().nullable().optional(),
  details: z.record(z.string(), z.unknown()).default({}),
});
export type RunnerCaseResult = z.infer<typeof RunnerCaseResultSchema>;

export const RunnerResultSchema = z.object({
  verdict: RunVerdictSchema,
  phase: RunnerPhaseSchema.default("complete"),
  error: z.string().nullable().optional(),
  startup_ms: z.number().nonnegative(),
  import_ms: z.number().nonnegative(),
  execution_ms: z.number().nonnegative(),
  validation_ms: z.number().nonnegative(),
  stdout: z.string().default(""),
  stderr: z.string().default(""),
  truncated: z.boolean().default(false),
  stdout_truncated: z.boolean().default(false),
  stderr_truncated: z.boolean().default(false),
  torch_available: z.boolean().optional(),
  python_version: z.string().optional(),
  numpy_version: z.string().optional(),
  cases: z.array(RunnerCaseResultSchema),
});
export type RunnerResult = z.infer<typeof RunnerResultSchema>;
