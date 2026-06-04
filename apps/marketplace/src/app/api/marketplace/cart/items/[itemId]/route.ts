import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type Params = { params: Promise<{ itemId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { itemId } = await params;
  const body = await request.text();
  const res = await marketplaceBackendFetch(
    `/api/marketplace/cart/items/${encodeURIComponent(itemId)}`,
    { method: "PATCH", body },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { itemId } = await params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/cart/items/${encodeURIComponent(itemId)}`,
    { method: "DELETE" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
