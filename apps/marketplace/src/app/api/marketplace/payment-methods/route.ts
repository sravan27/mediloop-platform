import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export async function GET() {
  const res = await marketplaceBackendFetch("/api/marketplace/payment-methods");
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
