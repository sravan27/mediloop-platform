import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export async function POST(request: Request) {
  const body = await request.text();
  const res = await marketplaceBackendFetch("/api/marketplace/cart/items", {
    method: "POST",
    body,
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
