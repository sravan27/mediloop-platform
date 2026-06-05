import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ listingId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { listingId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/listings/${encodeURIComponent(listingId)}/save`,
    { method: "POST" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { listingId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/listings/${encodeURIComponent(listingId)}/save`,
    { method: "DELETE" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
