import type { RedactionFinding } from "../contracts/llm";

export type RedactionKind = RedactionFinding["kind"];

export interface RedactionOptions {
  /** Additional literal or regex markers that indicate restricted content. */
  restrictedMarkers?: string[];
  /** If true, any restricted marker match causes fail-closed rejection. Default: true. */
  blockOnRestrictedMarker?: boolean;
  /** Optional hook run during redaction (primarily for verifying fail-closed behavior in tests). */
  transformHook?: (text: string) => string;
}

export type RedactionResult =
  | {
      ok: true;
      text: string;
      findings: RedactionFinding[];
    }
  | {
      ok: false;
      error: string;
      findings: RedactionFinding[];
    };

export class RedactionError extends Error {
  readonly code: "REDACTION_FILTER_ERROR" | "UNREDACTED_MARKER" | "RESTRICTED_SOURCE";

  constructor(
    code: RedactionError["code"],
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "RedactionError";
    this.code = code;
  }
}

const DEFAULT_RESTRICTED_MARKERS = [
  "<!-- bagu:restricted -->",
  "BAGU_RESTRICTED_SOURCE",
  "[BAGU_RESTRICTED]",
];

interface PatternRule {
  kind: RedactionKind;
  regex: RegExp;
  replace: string | ((match: string, ...groups: string[]) => string);
  /** Verification regex without global flag to confirm no unredacted match survives. */
  verifyRegex: RegExp;
}

const PATTERN_RULES: PatternRule[] = [
  {
    kind: "private_key",
    regex:
      /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|$)/g,
    replace: "[REDACTED_PRIVATE_KEY]",
    verifyRegex: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
  },
  {
    kind: "bearer_token",
    regex: /\bBearer\s+(?!\[REDACTED_TOKEN\])[A-Za-z0-9._~+/=-]{12,}/gi,
    replace: "Bearer [REDACTED_TOKEN]",
    verifyRegex: /\bBearer\s+(?!\[REDACTED_TOKEN\])[A-Za-z0-9._~+/=-]{12,}/i,
  },
  {
    kind: "api_key",
    regex:
      /\b(?:sk-(?:proj-|ant-|svcacct-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    replace: "[REDACTED_API_KEY]",
    verifyRegex:
      /\b(?:sk-(?:proj-|ant-|svcacct-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/,
  },
  {
    kind: "env_secret",
    regex:
      /(^[ \t]*(?:export[ \t]+)?(?:[A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|ACCESS_KEY|AUTH_KEY|CLIENT_SECRET|CREDENTIALS|DATABASE_URL|REDIS_URL|DSN)[A-Z0-9_]*)[ \t]*=[ \t]*)(?!"\[REDACTED_ENV_SECRET\]"|'\[REDACTED_ENV_SECRET\]'|\[REDACTED_ENV_SECRET\]|\[REDACTED_API_KEY\]|\[REDACTED_PRIVATE_KEY\])(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s#\r\n]+)/gm,
    replace: "$1[REDACTED_ENV_SECRET]",
    verifyRegex:
      /(?:^|\n)[ \t]*(?:export[ \t]+)?(?:[A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|ACCESS_KEY|AUTH_KEY|CLIENT_SECRET|CREDENTIALS|DATABASE_URL|DSN)[A-Z0-9_]*)[ \t]*=[ \t]*(?!"\[REDACTED_ENV_SECRET\]"|'\[REDACTED_ENV_SECRET\]'|\[REDACTED_ENV_SECRET\]|\[REDACTED_API_KEY\]|\[REDACTED_PRIVATE_KEY\])(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s#\r\n]+)/,
  },
  {
    kind: "local_path",
    regex:
      /(?:\/(?:Users|home)\/[A-Za-z0-9._-]+(?:\/[^\s"'`()[\]{},;<>]*)?|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+(?:\\[^\s"'`()[\]{},;<>]*)?|[A-Za-z]:\/Users\/[A-Za-z0-9._-]+(?:\/[^\s"'`()[\]{},;<>]*)?)/g,
    replace: "[REDACTED_PATH]",
    verifyRegex:
      /(?:\/(?:Users|home)\/[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+|[A-Za-z]:\/Users\/[A-Za-z0-9._-]+)/,
  },
];

export function mergeFindings(
  ...findingLists: RedactionFinding[][]
): RedactionFinding[] {
  const counts = new Map<RedactionKind, number>();
  for (const list of findingLists) {
    for (const item of list) {
      counts.set(item.kind, (counts.get(item.kind) ?? 0) + item.count);
    }
  }
  const merged: RedactionFinding[] = [];
  for (const [kind, count] of counts.entries()) {
    if (count > 0) {
      merged.push({ kind, count });
    }
  }
  return merged;
}

/**
 * Redacts secrets, tokens, `.env` values, private keys, and absolute local
 * filesystem paths. Fails closed if any redaction step throws or if any
 * restricted marker / unredacted secret pattern survives filtering.
 */
export function redactText(
  input: string,
  options: RedactionOptions = {},
): RedactionResult {
  const findingsMap = new Map<RedactionKind, number>();
  const blockOnRestricted = options.blockOnRestrictedMarker ?? true;
  const markers = [
    ...DEFAULT_RESTRICTED_MARKERS,
    ...(options.restrictedMarkers ?? []),
  ];

  try {
    let text = input;

    if (options.transformHook) {
      text = options.transformHook(text);
    }

    if (blockOnRestricted) {
      for (const marker of markers) {
        if (marker && text.includes(marker)) {
          return {
            ok: false,
            error: `Restricted source marker detected: payload blocked (fail-closed).`,
            findings: [],
          };
        }
      }
    }

    for (const rule of PATTERN_RULES) {
      let matchCount = 0;
      rule.regex.lastIndex = 0;
      text = text.replace(rule.regex, (...args) => {
        matchCount += 1;
        if (typeof rule.replace === "string") {
          return rule.replace.replace(/\$(\d+)/g, (_m, idx) => {
            const groupIdx = Number(idx);
            const value = args[groupIdx];
            return typeof value === "string" ? value : "";
          });
        }
        return rule.replace(...(args as [string, ...string[]]));
      });
      if (matchCount > 0) {
        findingsMap.set(rule.kind, (findingsMap.get(rule.kind) ?? 0) + matchCount);
      }
    }

    const findings: RedactionFinding[] = [];
    for (const [kind, count] of findingsMap.entries()) {
      findings.push({ kind, count });
    }

    // Fail-closed post-redaction verification scan
    for (const rule of PATTERN_RULES) {
      if (rule.verifyRegex.test(text)) {
        return {
          ok: false,
          error: `Unredacted ${rule.kind} marker remained after redaction (fail-closed).`,
          findings,
        };
      }
    }

    if (blockOnRestricted) {
      for (const marker of markers) {
        if (marker && text.includes(marker)) {
          return {
            ok: false,
            error: `Unredacted restricted marker remained after redaction (fail-closed).`,
            findings,
          };
        }
      }
    }

    return { ok: true, text, findings };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown filter error";
    return {
      ok: false,
      error: `Redaction filter failed (${message}); dispatch blocked (fail-closed).`,
      findings: [],
    };
  }
}

export type RedactObjectResult<T> =
  | { ok: true; value: T; findings: RedactionFinding[] }
  | { ok: false; error: string; findings: RedactionFinding[] };

/**
 * Recursively redacts all string values inside a JSON-compatible structure.
 * Fails closed on any redaction error or restricted marker.
 */
export function redactValue<T>(
  value: T,
  options: RedactionOptions = {},
): RedactObjectResult<T> {
  const collected: RedactionFinding[] = [];

  try {
    const walk = (node: unknown): unknown => {
      if (typeof node === "string") {
        const res = redactText(node, options);
        if (!res.ok) {
          throw new RedactionError("REDACTION_FILTER_ERROR", res.error);
        }
        collected.push(...res.findings);
        return res.text;
      }
      if (Array.isArray(node)) {
        return node.map((item) => walk(item));
      }
      if (node !== null && typeof node === "object") {
        const out: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
          out[key] = walk(val);
        }
        return out;
      }
      return node;
    };

    const sanitized = walk(value) as T;
    return {
      ok: true,
      value: sanitized,
      findings: mergeFindings(collected),
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error
        ? err.message
        : "Redaction failed while walking payload (fail-closed).";
    return {
      ok: false,
      error: errorMessage,
      findings: mergeFindings(collected),
    };
  }
}

/**
 * Safe redaction for error messages and diagnostic logs.
 * Never throws and never returns unredacted secrets or local paths.
 */
export function sanitizeForLog(text: string): string {
  const result = redactText(text, { blockOnRestrictedMarker: false });
  if (!result.ok) {
    return "[REDACTED_LOG_ENTRY]";
  }
  return result.text;
}
