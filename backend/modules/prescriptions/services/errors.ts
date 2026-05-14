/**
 * Lightweight error class the prescription service layer throws when a
 * domain rule is violated. The global error handler in `backend/main.ts`
 * reads `.status` and `.message` to render the HTTP response, so anything
 * thrown by the service surfaces as the right HTTP code without per-route
 * try/catch ladders.
 *
 * Use `PrescriptionServiceError.notFound(...)` / `.forbidden(...)` / etc.
 * to keep call sites short and the status codes consistent.
 */
export class PrescriptionServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "PrescriptionServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ): PrescriptionServiceError {
    return new PrescriptionServiceError(400, code, message, details);
  }

  static unauthorized(
    code = "unauthorized",
    message = "Authentication required",
  ): PrescriptionServiceError {
    return new PrescriptionServiceError(401, code, message);
  }

  static forbidden(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ): PrescriptionServiceError {
    return new PrescriptionServiceError(403, code, message, details);
  }

  static notFound(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ): PrescriptionServiceError {
    return new PrescriptionServiceError(404, code, message, details);
  }

  static conflict(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ): PrescriptionServiceError {
    return new PrescriptionServiceError(409, code, message, details);
  }
}
