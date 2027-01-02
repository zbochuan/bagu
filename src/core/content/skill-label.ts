// @see doc/subsystems/content-and-cards.md

export function formatSkillLabel(skillId: string): string {
  const last = skillId.split(".").at(-1) ?? skillId;
  return last
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
