// @see doc/subsystems/runner-and-privacy.md
import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "bagu_sid";
export const CSRF_HEADER_NAME = "x-bagu-csrf";

const DEFAULT_PORT = 3000;
const DEFAULT_TOKEN_TTL_SECONDS = 60 * 60 * 24; // 24h

const EPHEMERAL_SECRET =
  process.env.BAGU_CSRF_SECRET || crypto.randomBytes(32).toString("hex");

export interface RequestGuardOptions {
  port?: number;
  allowedHosts?: string[];
  allowedOrigins?: string[];
  secret?: string;
  tokenTtlSeconds?: number;
  nowUnixSeconds?: number;
}

export type GuardResult =
  | { ok: true; sessionId: string | null }
  | {
      ok: false;
      status: 400 | 403;
      code:
        | "INVALID_HOST"
        | "INVALID_ORIGIN"
        | "CROSS_SITE_BLOCKED"
        | "MISSING_SESSION"
        | "MISSING_CSRF_TOKEN"
        | "INVALID_CSRF_TOKEN"
        | "EXPIRED_CSRF_TOKEN";
      reason: string;
    };

export function resolvePort(port?: number): number {
  if (typeof port === "number" && Number.isInteger(port) && port > 0) {
    return port;
  }
  const envPort = Number.parseInt(process.env.PORT ?? "", 10);
  if (Number.isInteger(envPort) && envPort > 0 && envPort < 65536) {
    return envPort;
  }
  return DEFAULT_PORT;
}

export function getAllowedHosts(options: RequestGuardOptions = {}): Set<string> {
  if (options.allowedHosts && options.allowedHosts.length > 0) {
    return new Set(options.allowedHosts.map((h) => h.toLowerCase()));
  }
  const port = resolvePort(options.port);
  return new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
}

export function getAllowedOrigins(
  options: RequestGuardOptions = {},
): Set<string> {
  if (options.allowedOrigins && options.allowedOrigins.length > 0) {
    return new Set(options.allowedOrigins.map((o) => o.toLowerCase()));
  }
  const port = resolvePort(options.port);
  return new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
}

function getSecret(options: RequestGuardOptions): string {
  return options.secret ?? EPHEMERAL_SECRET;
}

function computeSignature(
  sessionId: string,
  issuedAtUnix: number,
  nonce: string,
  secret: string,
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${sessionId}.${issuedAtUnix}.${nonce}`)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateSessionId(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function issueCsrfToken(
  sessionId: string,
  options: RequestGuardOptions = {},
): string {
  const issuedAtUnix =
    options.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(12).toString("base64url");
  const sig = computeSignature(sessionId, issuedAtUnix, nonce, getSecret(options));
  return `${issuedAtUnix}.${nonce}.${sig}`;
}

export function verifyCsrfToken(
  sessionId: string,
  token: string,
  options: RequestGuardOptions = {},
): { ok: true } | { ok: false; code: "INVALID_CSRF_TOKEN" | "EXPIRED_CSRF_TOKEN"; reason: string } {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return {
      ok: false,
      code: "INVALID_CSRF_TOKEN",
      reason: "Malformed CSRF token.",
    };
  }
  const [issuedAtRaw, nonce, providedSig] = parts;
  if (!issuedAtRaw || !nonce || !providedSig) {
    return {
      ok: false,
      code: "INVALID_CSRF_TOKEN",
      reason: "Malformed CSRF token segments.",
    };
  }
  if (!/^\d+$/.test(issuedAtRaw)) {
    return {
      ok: false,
      code: "INVALID_CSRF_TOKEN",
      reason: "Invalid CSRF timestamp.",
    };
  }
  const issuedAtUnix = Number.parseInt(issuedAtRaw, 10);
  const nowUnix = options.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  const ttl = options.tokenTtlSeconds ?? DEFAULT_TOKEN_TTL_SECONDS;
  if (issuedAtUnix > nowUnix + 60 || nowUnix - issuedAtUnix > ttl) {
    return {
      ok: false,
      code: "EXPIRED_CSRF_TOKEN",
      reason: "CSRF token has expired.",
    };
  }
  const expectedSig = computeSignature(
    sessionId,
    issuedAtUnix,
    nonce,
    getSecret(options),
  );
  if (!safeEqual(providedSig, expectedSig)) {
    return {
      ok: false,
      code: "INVALID_CSRF_TOKEN",
      reason: "CSRF token signature does not match session.",
    };
  }
  return { ok: true };
}

export function parseCookieHeader(
  cookieHeader: string | null,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function getSessionIdFromRequest(request: Request): string | null {
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const sid = cookies[SESSION_COOKIE_NAME];
  return sid && sid.length >= 16 ? sid : null;
}

export function buildSessionCookieHeader(sessionId: string): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Strict`;
}

export function verifyHost(
  request: Request,
  options: RequestGuardOptions = {},
): GuardResult {
  const hostHeader = request.headers.get("host");
  if (!hostHeader) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_HOST",
      reason: "Missing Host header.",
    };
  }
  const allowedHosts = getAllowedHosts(options);
  if (!allowedHosts.has(hostHeader.trim().toLowerCase())) {
    return {
      ok: false,
      status: 403,
      code: "INVALID_HOST",
      reason: `Host '${hostHeader}' is not in the local allowlist.`,
    };
  }
  return { ok: true, sessionId: getSessionIdFromRequest(request) };
}

export function verifyMutatingRequest(
  request: Request,
  options: RequestGuardOptions = {},
): GuardResult {
  const hostCheck = verifyHost(request, options);
  if (!hostCheck.ok) return hostCheck;

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return {
      ok: false,
      status: 403,
      code: "CROSS_SITE_BLOCKED",
      reason: `Cross-site request blocked (Sec-Fetch-Site: ${secFetchSite}).`,
    };
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return {
      ok: false,
      status: 403,
      code: "INVALID_ORIGIN",
      reason: "Missing Origin header on mutating request.",
    };
  }
  const allowedOrigins = getAllowedOrigins(options);
  if (!allowedOrigins.has(originHeader.trim().toLowerCase())) {
    return {
      ok: false,
      status: 403,
      code: "INVALID_ORIGIN",
      reason: `Origin '${originHeader}' is not in the exact allowlist.`,
    };
  }

  const sessionId = hostCheck.sessionId;
  if (!sessionId) {
    return {
      ok: false,
      status: 403,
      code: "MISSING_SESSION",
      reason: "Missing session cookie for CSRF verification.",
    };
  }

  const csrfToken = request.headers.get(CSRF_HEADER_NAME);
  if (!csrfToken) {
    return {
      ok: false,
      status: 403,
      code: "MISSING_CSRF_TOKEN",
      reason: `Missing ${CSRF_HEADER_NAME} header.`,
    };
  }

  const tokenCheck = verifyCsrfToken(sessionId, csrfToken, options);
  if (!tokenCheck.ok) {
    return {
      ok: false,
      status: 403,
      code: tokenCheck.code,
      reason: tokenCheck.reason,
    };
  }

  return { ok: true, sessionId };
}

export function issueCsrfBundleForRequest(
  request: Request,
  options: RequestGuardOptions = {},
): {
  sessionId: string;
  csrfToken: string;
  setCookieHeader: string | null;
} {
  const existing = getSessionIdFromRequest(request);
  const sessionId = existing ?? generateSessionId();
  const csrfToken = issueCsrfToken(sessionId, options);
  return {
    sessionId,
    csrfToken,
    setCookieHeader: existing ? null : buildSessionCookieHeader(sessionId),
  };
}
