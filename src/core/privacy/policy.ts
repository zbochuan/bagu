import type { PrivacyPolicy } from "../contracts/common";

export const PRIVACY_POLICY_RANK: Record<PrivacyPolicy, number> = {
  local_only: 0,
  cloud_minimal: 1,
  cloud_full: 2,
};

/**
 * Policy lattice join (most restrictive / minimum privilege):
 * returns min(local_only < cloud_minimal < cloud_full).
 */
export function resolveEffectivePrivacyPolicy(
  workspace: PrivacyPolicy,
  session?: PrivacyPolicy | null,
  source?: PrivacyPolicy | null,
): PrivacyPolicy {
  let effective: PrivacyPolicy = workspace;

  if (session && PRIVACY_POLICY_RANK[session] < PRIVACY_POLICY_RANK[effective]) {
    effective = session;
  }
  if (source && PRIVACY_POLICY_RANK[source] < PRIVACY_POLICY_RANK[effective]) {
    effective = source;
  }

  return effective;
}

export function isPolicyAtLeast(
  policy: PrivacyPolicy,
  minimum: PrivacyPolicy,
): boolean {
  return PRIVACY_POLICY_RANK[policy] >= PRIVACY_POLICY_RANK[minimum];
}

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/**
 * Returns true ONLY if the provided URL or hostname strictly targets a loopback
 * interface (`127.0.0.1`, `localhost`, or `::1`).
 * Rejects tricks like `localhost.evil.com`, `127.0.0.1.nip.io`, `0.0.0.0`,
 * non-http(s) schemes, and malformed URLs.
 */
export function isLoopbackHost(hostOrUrl: string): boolean {
  const trimmed = hostOrUrl.trim();
  if (!trimmed) {
    return false;
  }

  // Raw hostname (no scheme)
  if (!trimmed.includes("://")) {
    const lower = trimmed.toLowerCase();
    // Strip single trailing port if unambiguous
    if (LOOPBACK_HOSTNAMES.has(lower)) {
      return true;
    }
    try {
      const parsed = new URL(`http://${trimmed}`);
      return (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        LOOPBACK_HOSTNAMES.has(parsed.hostname.toLowerCase()) &&
        !parsed.username &&
        !parsed.password
      );
    } catch {
      return false;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return LOOPBACK_HOSTNAMES.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
