import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApplicationError } from "@/application";
import {
  verifyHost,
  verifyMutatingRequest,
  type RequestGuardOptions,
} from "@/infrastructure/security/request-guard";

export function guardGet(
  request: Request,
  options?: RequestGuardOptions,
): NextResponse | null {
  const result = verifyHost(request, options);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.reason, code: result.code },
      { status: result.status },
    );
  }
  return null;
}

export function guardMutating(
  request: Request,
  options?: RequestGuardOptions,
): NextResponse | null {
  const result = verifyMutatingRequest(request, options);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.reason, code: result.code },
      { status: result.status },
    );
  }
  return null;
}

export async function parseJsonBody<T = Record<string, unknown>>(
  request: Request,
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  try {
    const text = await request.text();
    if (!text.trim()) {
      return { ok: true, data: {} as T };
    }
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON request body", code: "INVALID_JSON" },
        { status: 400 },
      ),
    };
  }
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApplicationError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      },
      { status: err.httpStatus },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        details: err.issues,
      },
      { status: 400 },
    );
  }

  if (err && typeof err === "object") {
    const e = err as {
      name?: string;
      message?: string;
      code?: string;
      status?: number;
      httpStatus?: number;
    };
    const msg = e.message ?? "Internal server error";
    const code = e.code;

    if (typeof e.httpStatus === "number" && e.httpStatus >= 400 && e.httpStatus < 600) {
      return NextResponse.json({ error: msg, code }, { status: e.httpStatus });
    }
    if (typeof e.status === "number" && e.status >= 400 && e.status < 600) {
      return NextResponse.json({ error: msg, code }, { status: e.status });
    }
    return NextResponse.json({ error: msg, code }, { status: 500 });
  }

  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
