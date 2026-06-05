import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ returnId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { returnId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/returns/${encodeURIComponent(returnId)}/cancel`,
    { method: "POST", body: JSON.stringify({}) },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
