import { getMarketplaceSessionToken } from "@/lib/marketplaceSessionServer";
import { getMediloopApiBase } from "@/lib/publicAppUrls";

export async function marketplaceBackendFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = await getMarketplaceSessionToken();
  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${getMediloopApiBase()}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}
