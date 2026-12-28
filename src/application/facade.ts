import { createContext, type BaguApplicationDeps } from "./context";
import type { BaguApplication } from "./types";
import { sessionCommands } from "./sessions";
import { executionCommands } from "./execution";
import { examinerCommands } from "./examiner";
import { evaluationCommands } from "./evaluation";
import { completionCommands } from "./completion";
import { workspaceCommands } from "./workspace";
import { workspaceQueries } from "./queries";

export type { BaguApplicationDeps } from "./context";

export function createBaguApplication(deps: BaguApplicationDeps): BaguApplication {
  const context = createContext(deps);
  return {
    ...sessionCommands(context),
    ...executionCommands(context),
    ...examinerCommands(context),
    ...evaluationCommands(context),
    ...completionCommands(context),
    ...workspaceCommands(context),
    ...workspaceQueries(context),
  };
}
