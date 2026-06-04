import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ orderId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { orderId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/orders/${encodeURIComponent(orderId)}`,
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
