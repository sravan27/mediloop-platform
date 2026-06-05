import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ listId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { listId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items`,
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function POST(request: Request, context: RouteContext) {
  const { listId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const res = await marketplaceBackendFetch(
    `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items`,
    { method: "POST", body: JSON.stringify(body) },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
