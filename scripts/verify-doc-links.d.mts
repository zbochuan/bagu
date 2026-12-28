export function auditDocLinks(rootDir?: string): {
  mdSources: number;
  checkedLinks: number;
  checkedCodeRefs: number;
  checkedEntrypoints: number;
  errors: string[];
};
