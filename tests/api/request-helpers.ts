import { CSRF_HEADER_NAME } from "@/infrastructure/security/request-guard";

export const LOCAL_HOST = "127.0.0.1:3000";
export const LOCAL_ORIGIN = "http://127.0.0.1:3000";

export function extractCookiePair(setCookie: string | null): string {
  if (!setCookie) throw new Error("Missing set-cookie header");
  return setCookie.split(";")[0] ?? "";
}

export function makeRequest(
  urlPath: string,
  init: {
    method?: string;
    host?: string;
    origin?: string | null;
    secFetchSite?: string;
    cookie?: string | null;
    csrf?: string | null;
    body?: unknown;
  } = {},
): Request {
  const headers = new Headers();
  headers.set("host", init.host ?? LOCAL_HOST);
  if (init.origin !== null && init.origin !== undefined) {
    headers.set("origin", init.origin);
  }
  if (init.secFetchSite) {
    headers.set("sec-fetch-site", init.secFetchSite);
  }
  if (init.cookie) {
    headers.set("cookie", init.cookie);
  }
  if (init.csrf) {
    headers.set(CSRF_HEADER_NAME, init.csrf);
  }
  if (init.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new Request(`http://${init.host ?? LOCAL_HOST}${urlPath}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}
