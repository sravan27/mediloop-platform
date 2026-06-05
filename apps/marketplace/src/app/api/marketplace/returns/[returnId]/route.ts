import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ returnId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { returnId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/returns/${encodeURIComponent(returnId)}`,
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
