export function parseDocSyncAcks(text: string): Map<string, string>;
export function evaluateBidirectionalDiff(input: {
  docMap: unknown;
  changedFiles: string[];
  ackText?: string;
}): {
  errors: string[];
  notices: string[];
};
export function auditDocCodeCoupling(
  rootDir?: string,
  options?: {
    writeMode?: boolean;
    diffRange?: [string, string] | null;
    extraAckText?: string;
  },
): {
  written: boolean;
  subsystems: number;
  errors: string[];
  notices: string[];
};
