import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = {
  params: Promise<{ orderId: string; orderItemId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { orderId, orderItemId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const res = await marketplaceBackendFetch(
    `/api/marketplace/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(orderItemId)}/reviews`,
    { method: "POST", body: JSON.stringify(body) },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
