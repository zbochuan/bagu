import { ApplicationError, type AssistantOptions } from "@/application";
import { NextResponse } from "next/server";

export async function assistantResponse<T>(request: Request, run: (options: AssistantOptions) => Promise<T>) {
  if (!request.headers.get("accept")?.includes("application/x-ndjson")) {
    return NextResponse.json(await run({ signal: request.signal }));
  }
  const cancelled = new AbortController();
  const timeout = AbortSignal.timeout(120_000);
  const signal = AbortSignal.any([request.signal, cancelled.signal, timeout]);
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: object) => {
        if (!cancelled.signal.aborted && !request.signal.aborted) {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        }
      };
      try {
        const result = await run({
          signal,
          onText: text => send({ text }),
          onPhase: phase => send({ phase }),
        });
        send({ result });
      } catch (err) {
        send({ error: timeout.aborted ? "Assistant timed out." :
          err instanceof ApplicationError ? err.message : "Assistant interrupted." });
      } finally {
        if (!cancelled.signal.aborted) controller.close();
      }
    },
    cancel() { cancelled.abort(); },
  });
  return new Response(stream, { headers: {
    "Content-Type": "application/x-ndjson; charset=utf-8",
    "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no",
  } });
}
