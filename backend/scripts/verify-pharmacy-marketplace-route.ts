/**
 * Quick check that GET /api/pharmacy/marketplace-products is registered (expects 401 without JWT).
 * Run while the API is up: deno run -A scripts/verify-pharmacy-marketplace-route.ts
 */
const base = Deno.env.get("API_BASE") ?? "http://localhost:8000";
const url = `${base}/api/pharmacy/marketplace-products?limit=1`;
const res = await fetch(url);
const body = await res.text();
console.log(`GET ${url}`);
console.log(`HTTP ${res.status}`);
console.log(body.slice(0, 200));
if (res.status === 404) {
  console.error(
    "\nRoute not found. Restart the API from backend/ after git pull main.\n" +
      "You should see: [startup] Pharmacy marketplace routes mounted",
  );
  Deno.exit(1);
}
if (res.status === 401) {
  console.log("\nOK — route is registered (401 without auth is expected).");
  Deno.exit(0);
}
console.log("\nUnexpected status (expected 401 without token).");
Deno.exit(1);
