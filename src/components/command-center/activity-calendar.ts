import type { StudyEntry } from "@/core/ports";

export function dayKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function midnight(date: Date, offset: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

export function activityWindow(today: Date, page: number, weeks = 26): { start: Date; end: Date; days: Date[] } {
  const length = weeks * 7;
  const nextSunday = 7 - today.getDay() - page * length;
  const start = midnight(today, nextSunday - length);
  const end = midnight(today, page === 0 ? 1 : nextSunday);
  const days = Array.from({ length }, (_, i) => midnight(start, i));
  return { start, end, days };
}

export function pageForDate(today: Date, date: Date, weeks = 26): number {
  // Compare calendar dates, so a local day can last 23 or 25 hours.
  const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  const saturday = dayNumber(today) + 6 - today.getDay();
  return Math.max(0, Math.floor((saturday - dayNumber(date)) / (weeks * 7)));
}

export function groupActivity(entries: readonly StudyEntry[], start: Date, end: Date): Map<string, StudyEntry[]> {
  const groups = new Map<string, StudyEntry[]>();
  const seen = new Set<string>();
  const inRange = entries
    .map((entry) => ({ entry, date: new Date(entry.endedAt) }))
    .filter(({ date }) => date >= start && date < end)
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  for (const { entry, date } of inRange) {
    if (seen.has(entry.sessionId)) continue;
    seen.add(entry.sessionId);
    const key = dayKey(date);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return groups;
}
