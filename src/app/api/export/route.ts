import { canonicalizeJson, sha256Hex } from "@/core/content/hash";
import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { app } = await getAppContainer();
    const data = await app.exportWorkspaceData();
    return new NextResponse(JSON.stringify({ ...data, checksum: sha256Hex(canonicalizeJson(data)) }), {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="bagu-${data.exportedAt.replaceAll(":", "-")}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
