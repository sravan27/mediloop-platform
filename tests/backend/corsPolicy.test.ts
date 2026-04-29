import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isCorsOriginAllowed,
  resolveAllowedCorsOrigins,
} from "../../backend/shared/config/corsPolicy.ts";

const ORIGINAL = Deno.env.get("CORS_ALLOWED_ORIGINS");

Deno.test("CORS policy uses explicit allowlist when configured", () => {
  Deno.env.set("CORS_ALLOWED_ORIGINS", "https://app.mediloop.lu,https://admin.mediloop.lu");
  const origins = resolveAllowedCorsOrigins("production");
  assertEquals(origins, ["https://app.mediloop.lu", "https://admin.mediloop.lu"]);
});

Deno.test("CORS policy allows explicit origin and blocks unknown origin", () => {
  const allowed = new Set(["https://app.mediloop.lu"]);
  assertEquals(
    isCorsOriginAllowed("https://app.mediloop.lu", "production", allowed),
    true,
  );
  assertEquals(
    isCorsOriginAllowed("https://evil.example", "production", allowed),
    false,
  );
});

Deno.test("CORS policy allows localhost origins in test env", () => {
  const allowed = new Set<string>();
  assertEquals(
    isCorsOriginAllowed("http://localhost:5173", "test", allowed),
    true,
  );
  assertEquals(
    isCorsOriginAllowed("http://127.0.0.1:3000", "test", allowed),
    true,
  );
  assertEquals(
    isCorsOriginAllowed("https://evil.example", "test", allowed),
    false,
  );
});

Deno.test("CORS policy blocks empty origin values", () => {
  const allowed = new Set(["https://app.mediloop.lu"]);
  assertEquals(isCorsOriginAllowed(null, "production", allowed), false);
  assertEquals(isCorsOriginAllowed("", "production", allowed), false);
});

Deno.test("CORS policy test cleanup", () => {
  if (ORIGINAL === undefined) {
    Deno.env.delete("CORS_ALLOWED_ORIGINS");
  } else {
    Deno.env.set("CORS_ALLOWED_ORIGINS", ORIGINAL);
  }
});

