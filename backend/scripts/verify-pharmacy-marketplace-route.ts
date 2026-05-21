/**
 * Quick check that pharmacy marketplace routes are registered (expects 401 without JWT).
 * Run while the API is up: deno run -A scripts/verify-pharmacy-marketplace-route.ts
 */
const base = Deno.env.get("API_BASE") ?? "http://localhost:8000";
const paths = [
  "/api/pharmacy/marketplace-products?limit=1",
  "/api/pharmacy/marketplace-products/facets",
];

let failed = false;
for (const path of paths) {
  const url = `${base}${path}`;
  const res = await fetch(url);
  const body = await res.text();
  console.log(`GET ${url}`);
  console.log(`HTTP ${res.status}`);
  console.log(body.slice(0, 120));
  if (res.status === 404) {
    console.error("Route not found — restart API from backend/ after pull.");
    failed = true;
  } else if (res.status !== 401) {
    console.error(`Unexpected status ${res.status} (expected 401 without token).`);
    failed = true;
  } else {
    console.log("OK\n");
  }
}

if (failed) {
  console.error(
    "\nFix: restart Deno API; confirm [startup] Pharmacy marketplace routes mounted.",
  );
  Deno.exit(1);
}
console.log("All marketplace routes registered.");
