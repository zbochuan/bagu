# Python 执行器与隐私安全子系统

[English](runner-and-privacy.md) | 中文

**runner-and-privacy** 子系统负责监管本地 Python 3.12 代码评测、声明式张量与数值判题器、本机回环 `Host`/`Origin` + CSRF 请求守卫以及外发模型载荷脱敏（遵循 [ADR-0006](../ADR/0006-runner-trust-boundary-and-data-privacy.zh.md)）。

## 1. 归属源码范围

- **执行器契约与隐私核心**：`src/core/contracts/runner.ts`、`src/core/privacy/policy.ts`、`src/core/privacy/redaction.ts`、`src/core/privacy/payload-builder.ts`
- **Node 进程监管与回环安全守卫**：`src/infrastructure/runner/python-runner.ts`、`src/infrastructure/runner/process-control.ts`、`src/infrastructure/security/request-guard.ts`、`src/app/api/_lib/http.ts`、`src/app/api/csrf/route.ts`
- **Python 3.12 评测内核**：`runner/execute.py`、`runner/runner_runtime.py`、`runner/fixture_execution.py`、`runner/comparators.py`、`runner/attention_comparators.py`、`runner/value_comparators.py`、`runner/pyproject.toml`

## 2. 权威类型契约

来源：`src/core/contracts/common.ts`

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

来源：`src/core/contracts/runner.ts`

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

来源：`src/infrastructure/security/request-guard.ts`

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

## 3. 信任边界与安全不变量

1. **无 Shell 进程组隔离**：`PythonRunner` 在一次性临时目录中无 Shell 直接拉起 `runner/.venv/bin/python`，剔除敏感环境变量，限制并发数（默认 2）与标准输出字节上限，并在超时或取消时终止整个子进程组。
2. **分阶段耗时与基础设施免责**：解释器启动与依赖导入耗时（`startup_ms`、`import_ms`）独立于用户代码预算 `execution_ms`；缺失 PyTorch 或协议异常归类为 `RUNNER_ERROR`，绝不计入学习者失误。
3. **回环 CSRF 与外发脱敏**：所有写接口均强制校验 `Host`、`Origin`、`Sec-Fetch-Site`、`bagu_sid` 与 HMAC 签名的 `x-bagu-csrf`；外发模型请求前自动擦除 API 密钥、令牌、私钥与本机路径。

## 4. 可编译调用示例

```ts check
import { redactText } from "@/core/privacy";
import { issueCsrfToken, verifyCsrfToken } from "@/infrastructure/security/request-guard";

const token = issueCsrfToken("session_1234567890abcdef", { secret: "unit-test-secret", nowUnixSeconds: 1_000 });
const check = verifyCsrfToken("session_1234567890abcdef", token, { secret: "unit-test-secret", nowUnixSeconds: 1_030 });
const cleaned = redactText("Path /Users/alice/secret and sk-1234567890abcdefghijklmnop");
void check.ok;
if (cleaned.ok) void cleaned.text;
```
