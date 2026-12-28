import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { syncContentDirectory } from "@/infrastructure/content";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const SyncBodySchema = z
  .object({
    confirmEmptyArchive: z.boolean().optional(),
  })
  .strict();

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const body = SyncBodySchema.parse(parsed.data);
    const { dbHandle } = await getAppContainer();
    const report = await syncContentDirectory(dbHandle.db, {
      confirmEmptyArchive: body.confirmEmptyArchive,
    });
    return NextResponse.json(report, { status: report.ok ? 200 : 409 });
  } catch (err) {
    return handleApiError(err);
  }
}
