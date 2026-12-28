import { NextResponse } from "next/server";
import { issueCsrfBundleForRequest } from "@/infrastructure/security/request-guard";
import { guardGet } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  const bundle = issueCsrfBundleForRequest(request);
  const res = NextResponse.json({ csrfToken: bundle.csrfToken });
  if (bundle.setCookieHeader) {
    res.headers.set("set-cookie", bundle.setCookieHeader);
  }
  return res;
}
