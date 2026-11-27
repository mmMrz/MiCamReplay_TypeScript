export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: string;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: string,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function toErrorDetails(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
