export function extractRouteHttpMethods(fileAbs: string): string[];
export function extractSqliteTables(schemaAbs: string): Map<string, string[]>;
export function auditDocCatalog(rootDir?: string): {
  apiRoutes: number;
  uiPages: number;
  sqliteTables: number;
  npmScripts: number;
  subsystems: number;
  errors: string[];
};
