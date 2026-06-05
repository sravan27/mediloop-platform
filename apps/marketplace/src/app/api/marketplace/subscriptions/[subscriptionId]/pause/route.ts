import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ subscriptionId: string }> };

async function postAction(subscriptionId: string, action: string) {
  const res = await marketplaceBackendFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}/${action}`,
    { method: "POST" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function POST(_request: Request, context: RouteContext) {
  const { subscriptionId } = await context.params;
  return postAction(subscriptionId, "pause");
}
