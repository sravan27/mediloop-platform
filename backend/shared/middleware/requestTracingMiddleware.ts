import { Context, Next } from "oak";

const REQUEST_ID_HEADER = "x-request-id";

function normalizeRequestId(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function getOrCreateRequestId(ctx: Context): string {
  const fromState = (ctx.state as { requestId?: string }).requestId;
  if (fromState?.trim()) return fromState.trim();

  const fromHeader = normalizeRequestId(ctx.request.headers.get(REQUEST_ID_HEADER));
  if (fromHeader) return fromHeader;

  return crypto.randomUUID();
}

export async function requestTracingMiddleware(ctx: Context, next: Next) {
  const requestId = getOrCreateRequestId(ctx);
  (ctx.state as { requestId?: string }).requestId = requestId;
  ctx.response.headers.set("X-Request-Id", requestId);
  await next();
  ctx.response.headers.set("X-Request-Id", requestId);
}

