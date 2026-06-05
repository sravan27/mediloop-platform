import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const res = await marketplaceBackendFetch("/api/marketplace/payment-methods/confirm", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
