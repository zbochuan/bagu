import { describe, expect, it } from "vitest";
import {
  CSRF_HEADER_NAME,
  buildSessionCookieHeader,
  issueCsrfBundleForRequest,
  issueCsrfToken,
  verifyCsrfToken,
  verifyHost,
  verifyMutatingRequest,
} from "@/infrastructure/security/request-guard";

const SECRET = "test-secret-for-request-guard-0123456789";

function makeRequest(
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
  } = {},
): Request {
  return new Request(url, {
    method: init.method ?? "POST",
    headers: init.headers,
  });
}

describe("request-guard security boundary", () => {
  it("allows localhost and 127.0.0.1 hosts on configured port and rejects foreign hosts", () => {
    const okLocal = verifyHost(
      makeRequest("http://127.0.0.1:3000/api/run", {
        method: "GET",
        headers: { host: "127.0.0.1:3000" },
      }),
      { port: 3000 },
    );
    expect(okLocal.ok).toBe(true);

    const okName = verifyHost(
      makeRequest("http://localhost:3000/api/run", {
        method: "GET",
        headers: { host: "localhost:3000" },
      }),
      { port: 3000 },
    );
    expect(okName.ok).toBe(true);

    const customPort = verifyHost(
      makeRequest("http://127.0.0.1:4123/api/run", {
        method: "GET",
        headers: { host: "127.0.0.1:4123" },
      }),
      { port: 4123 },
    );
    expect(customPort.ok).toBe(true);

    const badHost = verifyHost(
      makeRequest("http://evil.example:3000/api/run", {
        method: "GET",
        headers: { host: "evil.example:3000" },
      }),
      { port: 3000 },
    );
    expect(badHost.ok).toBe(false);
    if (!badHost.ok) {
      expect(badHost.code).toBe("INVALID_HOST");
      expect(badHost.status).toBe(403);
    }
  });

  it("issues and verifies session-bound CSRF tokens and rejects tampering/cross-session/expiry", () => {
    const now = 1_700_000_000;
    const sid = "session-aaaaaaaaaaaaaaaa";
    const otherSid = "session-bbbbbbbbbbbbbbbb";

    const token = issueCsrfToken(sid, { secret: SECRET, nowUnixSeconds: now });
    expect(
      verifyCsrfToken(sid, token, { secret: SECRET, nowUnixSeconds: now + 60 })
        .ok,
    ).toBe(true);

    const wrongSession = verifyCsrfToken(otherSid, token, {
      secret: SECRET,
      nowUnixSeconds: now,
    });
    expect(wrongSession.ok).toBe(false);

    const expired = verifyCsrfToken(sid, token, {
      secret: SECRET,
      nowUnixSeconds: now + 86_401,
      tokenTtlSeconds: 86_400,
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.code).toBe("EXPIRED_CSRF_TOKEN");
    }

    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(
      verifyCsrfToken(sid, tampered, { secret: SECRET, nowUnixSeconds: now })
        .ok,
    ).toBe(false);
  });

  it("accepts valid same-origin mutating POST requests and rejects cross-origin/missing-CSRF/cross-site", () => {
    const now = 1_700_000_000;
    const getReq = makeRequest("http://127.0.0.1:3000/api/csrf", {
      method: "GET",
      headers: { host: "127.0.0.1:3000" },
    });
    const bundle = issueCsrfBundleForRequest(getReq, {
      secret: SECRET,
      nowUnixSeconds: now,
    });
    expect(bundle.setCookieHeader).toContain("HttpOnly");
    expect(bundle.setCookieHeader).toContain("SameSite=Strict");

    const cookie = buildSessionCookieHeader(bundle.sessionId).split(";")[0]!;

    const validPost = verifyMutatingRequest(
      makeRequest("http://127.0.0.1:3000/api/run", {
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          cookie,
          [CSRF_HEADER_NAME]: bundle.csrfToken,
          "sec-fetch-site": "same-origin",
        },
      }),
      { secret: SECRET, nowUnixSeconds: now, port: 3000 },
    );
    expect(validPost.ok).toBe(true);

    const badOrigin = verifyMutatingRequest(
      makeRequest("http://127.0.0.1:3000/api/run", {
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://evil.example",
          cookie,
          [CSRF_HEADER_NAME]: bundle.csrfToken,
        },
      }),
      { secret: SECRET, nowUnixSeconds: now, port: 3000 },
    );
    expect(badOrigin.ok).toBe(false);
    if (!badOrigin.ok) expect(badOrigin.code).toBe("INVALID_ORIGIN");

    const missingCsrf = verifyMutatingRequest(
      makeRequest("http://127.0.0.1:3000/api/run", {
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          cookie,
        },
      }),
      { secret: SECRET, nowUnixSeconds: now, port: 3000 },
    );
    expect(missingCsrf.ok).toBe(false);
    if (!missingCsrf.ok) expect(missingCsrf.code).toBe("MISSING_CSRF_TOKEN");

    const crossSite = verifyMutatingRequest(
      makeRequest("http://127.0.0.1:3000/api/run", {
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          cookie,
          [CSRF_HEADER_NAME]: bundle.csrfToken,
          "sec-fetch-site": "cross-site",
        },
      }),
      { secret: SECRET, nowUnixSeconds: now, port: 3000 },
    );
    expect(crossSite.ok).toBe(false);
    if (!crossSite.ok) expect(crossSite.code).toBe("CROSS_SITE_BLOCKED");
  });
});
