# ADR-0006: Runner trust boundary and local data privacy

English | [中文](0006-runner-trust-boundary-and-data-privacy.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted |
| Date | 2026-12-28 |
| Revises | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) section 2.5 and [ADR-0002](0002-local-first-dual-store-and-core-architecture.md) sections 2.4.B–C, 2.5 and 3 |

## 1. Supported execution boundary

v0.1 supports one person running trusted code on their own workstation. A [Python 3.12 virtual environment](https://docs.python.org/3.12/library/venv.html) managed by `uv` isolates dependencies. A subprocess running as the user can still access that user's files and network. Describe this mode as **trusted local execution**. Public judging, multi-user hosting and automatic execution of untrusted submissions are outside this boundary.

- Bind [Next.js development and production servers](https://nextjs.org/docs/app/api-reference/cli/next) explicitly to `127.0.0.1`. Allowlist the configured Host and exact Origin. Require same-origin POST requests with a session-bound anti-CSRF token for execution, writes and model calls. Reject missing or invalid credentials before dispatch.
- Execute only on explicit user action. Use a fixed interpreter and harness without a shell, a disposable working directory and an environment allowlist excluding provider tokens. Keep application secrets out of the runner protocol. These controls reduce accidental exposure while retaining host permissions.
- Treat imported and model-generated content as data. Accept schema-checked fixtures and approved comparator IDs only. Never load Python hooks, commands or dependencies from a card. Untrusted executable content must stay disabled until a separate backend enforces filesystem, network, process and resource isolation.

## 2. Execution and judging contract

A parent process supervises a fresh worker. Limit concurrency, memory, process count and both output streams. Document platform limits and disable unsupported execution profiles. On cancellation or timeout, stop the process group and clean up. Capture user stdout and stderr separately from the bounded, validated JSON result. A broken protocol is a runner error.

| Measurement | Decision |
| :--- | :--- |
| `startup_ms`, `import_ms` | Budget interpreter startup and trusted dependency imports separately. Missing PyTorch or environment timeouts produce `RUNNER_ERROR`. |
| `execution_ms` | Apply the exercise budget (default 5 seconds) to user code including its own imports. Only exceeding this budget yields `TLE`. |
| `validation_ms` | Validate outputs with trusted comparators. A mismatch yields `WA`. Invalid fixtures or comparator failures yield `RUNNER_ERROR`. |

Retain `AC`, `RE` and `SYNTAX_ERROR` for successful tests, user exceptions and syntax errors. Report the failing phase and a bounded diagnostic. Exclude infrastructure failures and cancellations from grading. Benchmark cold and warm runs on the target machine before promising startup latency.

Tensor fixtures specify seed, input limits, shape, dtype, comparison axis, `atol`, `rtol` and NaN/Inf policy. Gradient checks are opt-in. A Softmax fixture covers large positive and negative values, multidimensional inputs, normalization along the requested axis and output shape.

## 3. Model access and retention

Enforce policy in one outbound adapter for hints, grading, planning and Intake. Start with Local Only. Require explicit opt-in per remote provider and show the destination and payload preview before enabling it. Apply the most restrictive of workspace, session and source permissions. Never fall back from local to cloud automatically.

| Policy | Maximum permitted context |
| :--- | :--- |
| Local Only | Use configured local inference or continue manually. No external model requests. |
| Cloud Minimal | Send necessary parts of the current prompt, rubric and selected answer or code. Exclude prior sessions, profile and raw logs. |
| Cloud Full | May also include approved history summaries, skill evidence and selected diagnostics within a token budget. |

Exclude secrets, local paths and restricted sources from remote payloads and diagnostic logs. Block dispatch if filtering fails. Keep raw drafts, transcripts and runs in local runtime storage with configurable retention. Provide export and deletion. Expiring raw evidence removes its copies and marks dependent findings as unverifiable. Rebuild affected aggregates. Keep scheduling history separately unless the user deletes it too.

**Trade-off and checks.** Default privacy limits personalization. Verify rejected cross-origin requests, clean worker environments, output truncation, process cleanup, zero cloud calls in Local Only and removal of deleted evidence from future prompts. Local deletion cannot recall data already sent to a provider.
