export const FORBIDDEN_EXECUTABLE_KEYS = new Set<string>([
  "code",
  "hook",
  "validator",
  "script",
  "command",
  "eval",
  "exec",
  // Additional keys blocked by runner/comparators.py (ADR-0006)
  "fn",
  "func",
  "function",
  "comparator_code",
  "setup_code",
  "teardown_code",
  "cmd",
  "python",
  "module",
  "import_path",
]);

export function findForbiddenExecutableKeys(
  value: unknown,
  pathPrefix = "fixtures",
): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      hits.push(
        ...findForbiddenExecutableKeys(value[i], `${pathPrefix}[${i}]`),
      );
    }
    return hits;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const lower = key.toLowerCase();
      const fullPath = `${pathPrefix}.${key}`;
      if (FORBIDDEN_EXECUTABLE_KEYS.has(lower)) {
        hits.push(fullPath);
      }
      hits.push(...findForbiddenExecutableKeys(record[key], fullPath));
    }
  }
  return hits;
}

export function isSafeRelativeContentPath(rawPath: string): boolean {
  if (!rawPath || typeof rawPath !== "string") {
    return false;
  }
  if (rawPath.includes("\0") || rawPath.includes("\\")) {
    return false;
  }
  if (rawPath.startsWith("/") || /^[a-zA-Z]:/.test(rawPath)) {
    return false;
  }
  const segments = rawPath.split("/");
  if (segments.length === 0) {
    return false;
  }
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") {
      return false;
    }
  }
  return true;
}

export function toPosixRelativePath(p: string): string {
  return p.replace(/\\/g, "/");
}

export function formatSkillName(skillId: string): string {
  return skillId
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
