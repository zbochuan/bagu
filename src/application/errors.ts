export type ApplicationErrorCode =
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "INVALID_TRANSITION"
  | "VERSION_CONFLICT"
  | "CONFLICT"
  | "MODE_FORBIDDEN"
  | "DEADLINE_EXCEEDED"
  | "STALE_OPERATION"
  | "INFRASTRUCTURE_ERROR";

export class ApplicationError extends Error {
  constructor(
    public readonly code: ApplicationErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApplicationError";
  }

  get httpStatus(): number {
    switch (this.code) {
      case "NOT_FOUND":
        return 404;
      case "VALIDATION_ERROR":
        return 400;
      case "MODE_FORBIDDEN":
        return 403;
      case "INVALID_TRANSITION":
      case "VERSION_CONFLICT":
      case "CONFLICT":
      case "DEADLINE_EXCEEDED":
      case "STALE_OPERATION":
        return 409;
      case "INFRASTRUCTURE_ERROR":
        return 502;
    }
  }
}
