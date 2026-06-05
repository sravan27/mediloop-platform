import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ subscriptionId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { subscriptionId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/subscriptions/${encodeURIComponent(subscriptionId)}/disable-auto-billing`,
    { method: "POST" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
