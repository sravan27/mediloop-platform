export class VisibilityServiceError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "VisibilityServiceError";
  }

  static notFound(code: string, message: string): VisibilityServiceError {
    return new VisibilityServiceError(404, code, message);
  }

  static badRequest(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ): VisibilityServiceError {
    return new VisibilityServiceError(400, code, message, details);
  }

  static conflict(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ): VisibilityServiceError {
    return new VisibilityServiceError(409, code, message, details);
  }
}
