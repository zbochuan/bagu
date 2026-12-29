import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  buildScratchpadRunnerRequest,
  MAX_SCRATCHPAD_BYTES,
} from "@/components/coding/scratchpad-runner";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const ScratchpadBodySchema = z.object({
  code: z.string(),
  snippet: z.string().min(1).max(MAX_SCRATCHPAD_BYTES),
  timeoutMs: z.number().int().positive().max(10_000).optional(),
  seed: z.number().int().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const { id } = await context.params;
    const body = ScratchpadBodySchema.parse(parsed.data);
    const { app, runner } = await getAppContainer();
    // Ensure session exists before executing; never mutate stage or FSRS.
    await app.getSessionDetail(id);

    const runnerRequest = buildScratchpadRunnerRequest({
      code: body.code,
      snippet: body.snippet,
      timeoutMs: body.timeoutMs,
      seed: body.seed,
    });
    const result = await runner.execute(runnerRequest);
    const firstCase = result.cases[0];

    return NextResponse.json({
      verdict: result.verdict,
      phase: result.phase,
      execution_ms: result.execution_ms,
      stdout: result.stdout,
      stderr: result.stderr,
      stdout_truncated: result.stdout_truncated,
      stderr_truncated: result.stderr_truncated,
      error: firstCase?.error ?? result.error ?? null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
