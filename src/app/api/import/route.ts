import { z } from "zod";
import { getAppContainer } from "@/application";
import { BackupSchema } from "@/core/contracts/backup";
import { canonicalizeJson, sha256Hex } from "@/core/content/hash";
import { guardMutating, parseJsonBody } from "../_lib/http";

const Input = z.strictObject({
  backup: BackupSchema.extend({ checksum: z.string() }),
  replace: z.literal(true),
});

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const invalid = () => Response.json({
    error: "Invalid or incomplete Bagu backup. Your workspace was not changed.",
  }, { status: 400 });

  try {
    const { checksum, ...data } = Input.parse(parsed.data).backup;
    if (sha256Hex(canonicalizeJson(data)) !== checksum) return invalid();
    const { app } = await getAppContainer();
    await app.restoreWorkspaceData(data);
    return Response.json({
      sessions: data.sessions.length,
      reviews: data.fsrsReviewLogs.length,
      takeaways: data.takeaways?.length ?? 0,
    });
  } catch {
    return invalid();
  }
}
