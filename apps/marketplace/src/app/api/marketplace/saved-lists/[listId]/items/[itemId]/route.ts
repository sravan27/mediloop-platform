import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type RouteContext = { params: Promise<{ listId: string; itemId: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  const { listId, itemId } = await context.params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(itemId)}`,
    { method: "DELETE" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
