# Runner and Privacy Subsystem

English | [中文](runner-and-privacy.zh.md)

The **runner-and-privacy** subsystem supervises local Python 3.12 test execution, declarative tensor/value comparators, loopback `Host`/`Origin` + CSRF request guards, and outbound payload redaction per [ADR-0006](../ADR/0006-runner-trust-boundary-and-data-privacy.md).

## 1. Owned Source Scope

- **Runner Contracts & Privacy Core**: `src/core/contracts/runner.ts`, `src/core/privacy/policy.ts`, `src/core/privacy/redaction.ts`, `src/core/privacy/payload-builder.ts`
- **Node Supervisor & Loopback Security**: `src/infrastructure/runner/python-runner.ts`, `src/infrastructure/runner/process-control.ts`, `src/infrastructure/security/request-guard.ts`, `src/app/api/_lib/http.ts`, `src/app/api/csrf/route.ts`
- **Python 3.12 Execution Harness**: `runner/execute.py`, `runner/runner_runtime.py`, `runner/fixture_execution.py`, `runner/comparators.py`, `runner/attention_comparators.py`, `runner/value_comparators.py`, `runner/pyproject.toml`

## 2. Authoritative Contracts

Source: `src/core/contracts/common.ts`

```ts type-equiv
const RunVerdictSchema = z.enum([
  "AC",
  "WA",
  "TLE",
  "RE",
  "SYNTAX_ERROR",
  "RUNNER_ERROR",
]);
type RunVerdict = z.infer<typeof RunVerdictSchema>;

const PrivacyPolicySchema = z.enum([
  "local_only",
  "cloud_minimal",
  "cloud_full",
]);
type PrivacyPolicy = z.infer<typeof PrivacyPolicySchema>;
```

Source: `src/core/contracts/runner.ts`

```ts type-equiv
const RunnerRequestSchema = z.object({
  code: z.string(),
  entrypoint: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  timeout_ms: z.number().int().positive().max(30_000).default(5_000),
  max_output_bytes: z.number().int().positive().max(1_048_576).default(65_536),
  seed: z.number().int().default(0),
  required_modules: z.array(z.string().min(1)).default([]),
  fixtures: z.array(RunnerFixtureInputSchema).min(1),
});
type RunnerRequest = z.infer<typeof RunnerRequestSchema>;

const RunnerResultSchema = z.object({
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
type RunnerResult = z.infer<typeof RunnerResultSchema>;
```

Source: `src/infrastructure/security/request-guard.ts`

```ts type-equiv
type GuardResult =
  | { ok: true; sessionId: string | null }
  | {
      ok: false;
      status: 400 | 403;
      code:
        | "INVALID_HOST"
        | "INVALID_ORIGIN"
        | "CROSS_SITE_BLOCKED"
        | "MISSING_SESSION"
        | "MISSING_CSRF_TOKEN"
        | "INVALID_CSRF_TOKEN"
        | "EXPIRED_CSRF_TOKEN";
      reason: string;
    };
```

## 3. Trust Boundary and Security Invariants

1. **Shell-Free Process Isolation**: `PythonRunner` spawns `runner/.venv/bin/python` directly without a shell inside a disposable temp directory, strips secret environment variables, caps concurrency (default 2), bounds stdout/stderr bytes, and kills the entire process group on timeout or abort.
2. **Phase-Separated Diagnostics**: Interpreter startup and dependency imports (`startup_ms`, `import_ms`) never count against the user's `execution_ms` budget; missing PyTorch or broken JSON yields `RUNNER_ERROR` without penalizing FSRS recall.
3. **Loopback CSRF & Outbound Redaction**: Every mutating API route validates `Host`, `Origin`, `Sec-Fetch-Site`, `bagu_sid`, and HMAC-signed `x-bagu-csrf`. Outbound model payloads scrub API keys, bearer tokens, private keys, and local workstation paths before dispatch.

## 4. Verified Usage Example

```ts check
import { redactText } from "@/core/privacy";
import { issueCsrfToken, verifyCsrfToken } from "@/infrastructure/security/request-guard";

const token = issueCsrfToken("session_1234567890abcdef", { secret: "unit-test-secret", nowUnixSeconds: 1_000 });
const check = verifyCsrfToken("session_1234567890abcdef", token, { secret: "unit-test-secret", nowUnixSeconds: 1_030 });
const cleaned = redactText("Path /Users/alice/secret and sk-1234567890abcdefghijklmnop");
void check.ok;
if (cleaned.ok) void cleaned.text;
```
