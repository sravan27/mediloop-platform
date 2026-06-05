import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ subscriptionId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { subscriptionId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}`,
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { subscriptionId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const res = await marketplaceBackendFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "PATCH", body: JSON.stringify(body) },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
